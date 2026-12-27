import { randomBytes } from 'node:crypto';
import { MongoClient, type Db } from 'mongodb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkLabel } from '../../src/core/rules';
import { createAuth, mongoAuthDatabase } from '../../src/server/auth';
import { mongoStore, prepareDatabase } from '../../src/server/mongo-store';
import { memoryStore, type SavedCheck, type ShareLink, type Store } from '../../src/server/store';
import { goodLabel, PACKED_ON } from '../rules/helpers';

/** Set this to test with a real database. A new one is made for each run, and deleted after. */
const uri = process.env.MONGODB_TEST_URI;
let client: MongoClient | undefined;
let db: Db | undefined;

beforeAll(async () => {
  if (!uri) return;
  client = await new MongoClient(uri, { serverSelectionTimeoutMS: 5000 }).connect();
  db = client.db(`labelgauge-test-${randomBytes(6).toString('hex')}`);
  await prepareDatabase(db);
});
afterAll(async () => {
  await db?.dropDatabase();
  await client?.close();
});
const realDatabase = () => {
  if (!db || !client) throw new Error('no database');
  return { db, client };
};

const at = (second: number) => new Date(Date.UTC(2030, 0, 1, 0, 0, second));
const id = () => randomBytes(12).toString('hex');
const check = (changes: Partial<SavedCheck> = {}): SavedCheck => ({
  id: id(),
  userId: id(),
  name: 'Soap',
  createdAt: at(0),
  facts: goodLabel(),
  result: checkLabel(goodLabel(), PACKED_ON),
  ...changes,
});
const linkTo = (saved: SavedCheck, changes: Partial<ShareLink> = {}): ShareLink => ({
  id: id(),
  checkId: saved.id,
  userId: saved.userId,
  tokenHash: id(),
  createdAt: at(0),
  expiresAt: at(30),
  ...changes,
});

const stores: [name: string, make: () => Store][] = [['memory', memoryStore]];
if (uri) stores.push(['MongoDB', () => mongoStore(realDatabase().db)]);

describe.each(stores)('%s store', (_, make) => {
  it('gives back exactly what was saved, only to its owner', async () => {
    const store = make();
    const saved = check();
    await store.addCheck(saved);
    expect(await store.findCheck(saved.userId, saved.id)).toEqual(saved);
    expect(await store.findCheck(id(), saved.id)).toBeUndefined();
    expect(await store.deleteCheck(id(), saved.id)).toBe(false);
    expect(await store.findCheck(saved.userId, saved.id)).toEqual(saved);
  });

  it('lists the newest first, and carries on after a position', async () => {
    const store = make();
    const userId = id();
    const checks = [3, 1, 2, 2, 2].map((second) => check({ userId, createdAt: at(second) }));
    for (const item of checks) await store.addCheck(item);
    await store.addCheck(check());

    const all = await store.listChecks(userId, 10);
    expect(all.map(({ createdAt }) => createdAt)).toEqual([3, 2, 2, 2, 1].map(at));
    expect(all[0]).not.toHaveProperty('facts');
    expect(all[0]).not.toHaveProperty('userId');
    const pages = [];
    for (let after = undefined as (typeof all)[number] | undefined; ;) {
      const [next] = await store.listChecks(userId, 1, after);
      if (!next) break;
      pages.push(next);
      after = next;
    }
    expect(pages).toEqual(all);
  });

  it('searches by the words in a name', async () => {
    const store = make();
    const userId = id();
    await store.addCheck(check({ userId, name: 'Hair Oil (200 ml)' }));
    await store.addCheck(check({ userId, name: 'Hair Gel' }));
    const find = async (...words: string[]) =>
      (await store.listChecks(userId, 10, undefined, words)).map(({ name }) => name).sort();
    expect(await find('hair')).toEqual(['Hair Gel', 'Hair Oil (200 ml)']);
    expect(await find('oil', 'hair', '(200')).toEqual(['Hair Oil (200 ml)']);
    expect(await find('.*')).toEqual([]);
  });

  it('finds a shared check until its link expires, is deleted, or the check is', async () => {
    const store = make();
    const saved = check();
    const links = [linkTo(saved), linkTo(saved), linkTo(saved, { expiresAt: at(5) })];
    await store.addCheck(saved);
    for (const link of links) await store.addLink(link);
    const [first, second, short] = links as [ShareLink, ShareLink, ShareLink];

    expect(await store.findShared(first.tokenHash, at(1))).toEqual(saved);
    expect(await store.findShared(short.tokenHash, at(5))).toBeUndefined();
    expect(await store.findShared(id(), at(1))).toBeUndefined();
    const working = await store.listLinks(saved.userId, saved.id, at(5));
    expect(new Set(working.map((link) => link.id))).toEqual(new Set([first.id, second.id]));
    expect(await store.listLinks(id(), saved.id, at(1))).toEqual([]);

    expect(await store.deleteLink(id(), first.id)).toBe(false);
    expect(await store.deleteLink(saved.userId, first.id)).toBe(true);
    expect(await store.findShared(first.tokenHash, at(1))).toBeUndefined();
    expect(await store.deleteCheck(saved.userId, saved.id)).toBe(true);
    expect(await store.findShared(second.tokenHash, at(1))).toBeUndefined();
    expect(await store.listLinks(saved.userId, saved.id, at(1))).toEqual([]);
  });

  it('deletes everything one user has, and nothing else', async () => {
    const store = make();
    const [mine, other] = [check(), check()];
    const [myLink, otherLink] = [linkTo(mine), linkTo(other)];
    for (const item of [mine, other]) await store.addCheck(item);
    for (const link of [myLink, otherLink]) await store.addLink(link);
    await store.deleteUser(mine.userId);
    expect(await store.listChecks(mine.userId, 10)).toEqual([]);
    expect(await store.findShared(myLink.tokenHash, at(1))).toBeUndefined();
    expect(await store.findShared(otherLink.tokenHash, at(1))).toEqual(other);
  });

  it('keeps one recovery code for each user, which works once', async () => {
    const store = make();
    const [mine, other] = [id(), id()];
    expect(await store.findRecovery(mine)).toBeUndefined();
    await store.setRecovery(mine, 'old', at(1));
    await store.setRecovery(mine, 'new', at(2));
    await store.setRecovery(other, 'theirs', at(3));
    expect(await store.findRecovery(mine)).toEqual(at(2));
    expect(await store.takeRecovery(mine, 'old')).toBe(false);
    expect(await store.takeRecovery(mine, 'theirs')).toBe(false);
    const together = await Promise.all([1, 2].map(() => store.takeRecovery(mine, 'new')));
    expect(together.filter(Boolean)).toHaveLength(1);
    expect(await store.findRecovery(mine)).toBeUndefined();
    await store.deleteUser(other);
    expect(await store.findRecovery(other)).toBeUndefined();
  });

  it('counts uses that arrive together without losing any', async () => {
    const store = make();
    const key = `save ${id()}`;
    const totals = await Promise.all(Array.from({ length: 20 }, () => store.count(key, at(60))));
    expect([...totals].sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(await store.count(key, at(120))).toBe(1);
  });
});

describe.runIf(uri)('accounts in MongoDB', () => {
  it('signs up, refuses the same email twice, signs in and deletes the account', async () => {
    const { db: real, client: connection } = realDatabase();
    const deleted: string[] = [];
    const auth = createAuth({
      database: mongoAuthDatabase(real, connection, false),
      secret: 'a secret that is only used in tests',
      siteUrl: 'http://localhost:3000',
      limitRequests: false,
      onDeleteUser: async (userId) => void deleted.push(userId),
    });
    const send = (path: string, body: object, cookie = '') =>
      auth.handler(
        new Request(`http://localhost:3000/api/auth/${path}`, {
          method: 'POST',
          headers: {
            origin: 'http://localhost:3000',
            'content-type': 'application/json',
            ...(cookie && { cookie }),
          },
          body: JSON.stringify(body),
        }),
      );
    const person = { name: 'a', email: 'a@example.com', password: 'correct horse battery' };
    const together = await Promise.all([1, 2].map(() => send('sign-up/email', person)));
    expect(together.filter(({ status }) => status === 200)).toHaveLength(1);

    const signedIn = await send('sign-in/email', person);
    expect(signedIn.status).toBe(200);
    const cookie = signedIn.headers.getSetCookie().map((line) => line.split(';')[0]);
    const done = await send('delete-user', { password: person.password }, cookie.join('; '));
    expect(done.status).toBe(200);
    expect(deleted).toHaveLength(1);
    expect((await send('sign-in/email', person)).status).toBe(401);
  });
});
