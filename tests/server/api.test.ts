import { beforeEach, describe, expect, it, vi } from 'vitest';
import { checkLabel, type LabelFacts } from '../../src/core/rules';
import { createApi, type Api } from '../../src/server/api';
import { createAuth, memoryAuthDatabase } from '../../src/server/auth';
import { ApiError } from '../../src/server/http';
import { memoryStore, type Store } from '../../src/server/store';
import { goodLabel, PACKED_ON, present, quantity } from '../rules/helpers';

const SITE = 'http://localhost:3000';
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

let store: Store;
let auth: ReturnType<typeof createAuth>;
let api: Api;
let now: Date;

beforeEach(() => {
  now = new Date('2026-12-24T10:00:00Z');
  store = memoryStore();
  auth = createAuth({
    database: memoryAuthDatabase(),
    secret: 'a secret that is only used in tests',
    siteUrl: SITE,
    limitRequests: false,
    onDeleteUser: (userId) => store.deleteUser(userId),
  });
  api = createApi({ auth, store, now: () => now });
});

const request = (method: string, path: string, body?: unknown, headers: HeadersInit = {}) =>
  new Request(`${SITE}${path}`, {
    method,
    headers: {
      host: 'localhost:3000',
      origin: SITE,
      'content-type': 'application/json',
      ...headers,
    },
    ...(body !== undefined && { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  });

/** Signs up for real and returns the cookie a browser would keep. */
async function signUp(email: string): Promise<{ cookie: string }> {
  const body = { name: email, email, password: 'correct horse battery' };
  const response = await auth.handler(request('POST', '/api/auth/sign-up/email', body));
  expect(response.status).toBe(200);
  const cookie = response.headers.getSetCookie().map((line) => line.split(';')[0]);
  return { cookie: cookie.join('; ') };
}

const badLabel = () => goodLabel({ unitPrice: { state: 'missing' } });
const draft = (changes: object = {}) => ({
  name: 'Dishwash 500 g',
  packedOn: PACKED_ON,
  facts: goodLabel(),
  ...changes,
});
async function save(user: HeadersInit, changes: object = {}): Promise<string> {
  const response = await api.saveCheck(request('POST', '/api/checks', draft(changes), user));
  expect(response.status).toBe(201);
  return ((await response.json()) as { id: string }).id;
}
const list = async (user: HeadersInit, query = '') => {
  const response = await api.listChecks(request('GET', `/api/checks${query}`, undefined, user));
  return (await response.json()) as { checks: { id: string; name: string }[]; next?: string };
};
const read = (user: HeadersInit, id: string) =>
  api.readCheck(request('GET', `/api/checks/${id}`, undefined, user), id);
const remove = (user: HeadersInit, id: string) =>
  api.deleteCheck(request('DELETE', `/api/checks/${id}`, undefined, user), id);
const share = (user: HeadersInit, id: string) =>
  api.shareCheck(request('POST', `/api/checks/${id}/share`, undefined, user), id);
const unshare = (user: HeadersInit, id: string) =>
  api.deleteLink(request('DELETE', `/api/share/${id}`, undefined, user), id);
const errorOf = async (response: Response) =>
  [response.status, ((await response.json()) as { error: { code: string } }).error.code] as const;

describe('saving', () => {
  it('works out the result again instead of trusting the browser', async () => {
    const user = await signUp('a@example.com');
    const id = await save(user, { facts: badLabel() });
    const saved = await (await read(user, id)).json();
    expect(saved).toMatchObject({
      name: 'Dishwash 500 g',
      createdAt: now.toISOString(),
      result: checkLabel(badLabel(), PACKED_ON),
    });
    expect(saved.result.verdict).toBe('fail');
    expect(JSON.stringify(saved)).not.toContain('userId');
  });

  it('refuses a result sent by the browser, and anything else it does not know', async () => {
    const user = await signUp('a@example.com');
    const send = async (body: unknown) =>
      errorOf(await api.saveCheck(request('POST', '/api/checks', body, user)));
    expect(await send(draft({ result: { verdict: 'pass' } }))).toEqual([400, 'invalid']);
    expect(await send(draft({ name: '  ' }))).toEqual([400, 'invalid']);
    expect(await send(draft({ packedOn: '2026-02-30' }))).toEqual([400, 'invalid']);
    expect(await send({ ...draft(), facts: { ...goodLabel(), artwork: 'JVBERi0' } })).toEqual([
      400,
      'invalid',
    ]);
    expect(await send('{not json')).toEqual([400, 'invalid']);
    expect(await send(null)).toEqual([400, 'invalid']);
  });

  it.each<[string, (facts: LabelFacts) => unknown]>([
    ['a size below zero', (facts) => ({ ...facts, panel: { ...facts.panel, heightMm: -1 } })],
    ['no size', (facts) => ({ ...facts, panel: { ...facts.panel, heightMm: 0 } })],
    ['half a paisa', (facts) => withMrp(facts, 0.5)],
    ['a number that is text', (facts) => withMrp(facts, '12500')],
    ['a missing detail list', (facts) => ({ ...facts, fields: {} })],
    ['very long text', (facts) => ({ ...facts, otherText: 'x'.repeat(20_001) })],
  ])('refuses %s', async (_, change) => {
    const user = await signUp('a@example.com');
    const body = draft({ facts: change(goodLabel()) });
    const response = await api.saveCheck(request('POST', '/api/checks', body, user));
    expect(await errorOf(response)).toEqual([400, 'invalid']);
  });
  const withMrp = (facts: LabelFacts, paise: unknown) => ({
    ...facts,
    fields: {
      ...facts.fields,
      mrp: { state: 'present', value: { paise, saysInclusiveOfAllTaxes: true } },
    },
  });

  it('saves a check that was made from photos', async () => {
    const user = await signUp('a@example.com');
    const facts = goodLabel();
    for (const field of Object.values(facts.fields)) {
      if (field.state === 'present') field.letters = { state: 'unmeasurable', reason: 'photo' };
    }
    const id = await save(user, { facts });
    expect(JSON.stringify(await (await read(user, id)).json())).toContain(
      'photo does not show real sizes',
    );
  });

  it('refuses a body that is too large before reading it as JSON', async () => {
    const user = await signUp('a@example.com');
    const response = await api.saveCheck(
      request('POST', '/api/checks', `"${'x'.repeat(200_000)}"`, user),
    );
    expect(await errorOf(response)).toEqual([413, 'too-large']);
  });

  it('refuses a body that says it is too large, without reading it', async () => {
    const user = await signUp('a@example.com');
    const sent = request('POST', '/api/checks', '{}', { ...user, 'content-length': '200000' });
    expect(await errorOf(await api.saveCheck(sent))).toEqual([413, 'too-large']);
    expect(sent.bodyUsed).toBe(false);
  });

  it('stops one account from saving without end, until the hour is over', async () => {
    const user = await signUp('a@example.com');
    const other = await signUp('b@example.com');
    for (let i = 0; i < 60; i++) await save(user);
    const again = () => api.saveCheck(request('POST', '/api/checks', draft(), user));
    expect(await errorOf(await again())).toEqual([429, 'too-many']);
    await save(other);
    now = new Date(now.getTime() + HOUR);
    expect((await again()).status).toBe(201);
  });
});

describe('listing', () => {
  it('gives the newest first, in pages, without the label details', async () => {
    const user = await signUp('a@example.com');
    for (let i = 1; i <= 45; i++) {
      // Several are saved in the same moment, so the order must not depend on time alone.
      if (i % 3 === 0) now = new Date(now.getTime() + 1000);
      await save(user, { name: `Label ${i}` });
    }
    const first = await list(user);
    expect(first.checks).toHaveLength(20);
    expect(first.checks[0]?.name).toBe('Label 45');
    expect(first.checks[0]).toMatchObject({ verdict: 'pass', packedOn: PACKED_ON });
    expect(first.checks[0]).not.toHaveProperty('facts');

    const second = await list(user, `?cursor=${first.next}`);
    const third = await list(user, `?cursor=${second.next}`);
    expect(third.next).toBeUndefined();
    const names = [first, second, third].flatMap(({ checks }) => checks.map(({ name }) => name));
    expect(new Set(names).size).toBe(45);
    expect(names).toHaveLength(45);
  });

  it('gives no verdict for a pack that is too small to need one', async () => {
    const user = await signUp('a@example.com');
    const tiny = present(quantity({ amountMilli: 5000, text: 'Net Wt. 5 g' }));
    await save(user, { facts: goodLabel({ netQuantity: tiny }) });
    const { checks } = await list(user);
    expect(checks[0]).toMatchObject({ status: 'exempt' });
    expect(checks[0]).not.toHaveProperty('verdict');
  });

  it('refuses a cursor it did not make', async () => {
    const user = await signUp('a@example.com');
    const response = await api.listChecks(
      request('GET', '/api/checks?cursor=%7B%22$gt%22:1%7D', undefined, user),
    );
    expect(await errorOf(response)).toEqual([400, 'invalid']);
  });
});

describe('two accounts', () => {
  it('cannot see, delete or share what the other saved', async () => {
    const [owner, stranger] = [await signUp('a@example.com'), await signUp('b@example.com')];
    const id = await save(owner);
    const link = (await (await share(owner, id)).json()) as { id: string; token: string };

    expect((await list(stranger)).checks).toEqual([]);
    // The answer is the same as for something that does not exist.
    for (const response of [
      await read(stranger, id),
      await remove(stranger, id),
      await share(stranger, id),
      await unshare(stranger, link.id),
      await read(stranger, 'no-such-check'),
    ]) {
      expect(await errorOf(response)).toEqual([404, 'not-found']);
    }
    expect((await read(owner, id)).status).toBe(200);
    expect(await api.sharedCheck(link.token)).toBeDefined();
  });

  it('needs a real session for everything', async () => {
    const owner = await signUp('a@example.com');
    const id = await save(owner);
    for (const nobody of [{}, { cookie: 'better-auth.session_token=made-up.signature' }]) {
      for (const response of [
        await api.saveCheck(request('POST', '/api/checks', draft(), nobody)),
        await api.listChecks(request('GET', '/api/checks', undefined, nobody)),
        await read(nobody, id),
        await remove(nobody, id),
        await share(nobody, id),
        await unshare(nobody, 'x'),
      ]) {
        expect(await errorOf(response)).toEqual([401, 'signed-out']);
      }
    }
  });

  it('refuses changes that another website asks for', async () => {
    const owner = await signUp('a@example.com');
    const id = await save(owner);
    const headers = { ...owner, 'sec-fetch-site': 'cross-site', origin: 'https://evil.example' };
    expect(await errorOf(await remove(headers, id))).toEqual([403, 'other-site']);
    const old = { ...owner, origin: 'https://evil.example' };
    expect(await errorOf(await share(old, id))).toEqual([403, 'other-site']);
    expect((await read(owner, id)).status).toBe(200);
  });

  it('accepts changes from a program that is not a browser', async () => {
    const owner = await signUp('a@example.com');
    const id = await save(owner);
    const sent = request('DELETE', `/api/checks/${id}`, undefined, owner);
    sent.headers.delete('origin');
    expect((await api.deleteCheck(sent, id)).ok).toBe(true);
  });
});

describe('sharing', () => {
  it('shows the report but nothing about the owner or the contact details', async () => {
    const owner = await signUp('a@example.com');
    const id = await save(owner, { facts: badLabel() });
    const { token, expiresAt } = (await (await share(owner, id)).json()) as Record<string, string>;
    expect(token).toMatch(/^[\w-]{22}$/);
    expect(new Date(expiresAt as string).getTime()).toBe(now.getTime() + 30 * DAY);

    const shared = await api.sharedCheck(token as string);
    expect(shared).toMatchObject({ name: 'Dishwash 500 g', result: { verdict: 'fail' } });
    expect(Object.keys(shared ?? {}).sort()).toEqual(['createdAt', 'name', 'result']);
    expect(JSON.stringify(shared)).not.toMatch(/a@example.com|Residency Road|1800/);
  });

  it('keeps only a fingerprint of the link', async () => {
    const add = vi.spyOn(store, 'addLink');
    const owner = await signUp('a@example.com');
    const { token } = (await (await share(owner, await save(owner))).json()) as { token: string };
    expect(JSON.stringify(add.mock.calls)).not.toContain(token);
  });

  it('stops working when it expires, is turned off, or its check is deleted', async () => {
    const owner = await signUp('a@example.com');
    const id = await save(owner);
    const make = async () => (await (await share(owner, id)).json()) as Record<string, string>;
    const [first, second] = [await make(), await make()];
    const { links } = (await (await read(owner, id)).json()) as { links: { id: string }[] };
    expect(links.map((link) => link.id).sort()).toEqual([first.id, second.id].sort());
    expect(JSON.stringify(links)).not.toMatch(/token/i);

    expect((await unshare(owner, first.id as string)).status).toBe(204);
    expect(await api.sharedCheck(first.token as string)).toBeUndefined();
    expect(await api.sharedCheck(second.token as string)).toBeDefined();

    const created = now;
    now = new Date(created.getTime() + 30 * DAY);
    expect(await api.sharedCheck(second.token as string)).toBeUndefined();
    now = created;
    expect((await remove(owner, id)).status).toBe(204);
    expect(await api.sharedCheck(second.token as string)).toBeUndefined();
    expect(await api.sharedCheck('x'.repeat(22))).toBeUndefined();
    expect(await api.sharedCheck('not a token')).toBeUndefined();
  });
});

describe('accounts', () => {
  it('removes every check and link when the account is deleted', async () => {
    const [owner, other] = [await signUp('a@example.com'), await signUp('b@example.com')];
    const { token } = (await (await share(owner, await save(owner))).json()) as { token: string };
    const kept = await save(other);

    const wrong = { password: 'not the password' };
    const refused = await auth.handler(request('POST', '/api/auth/delete-user', wrong, owner));
    expect(refused.status).toBeGreaterThanOrEqual(400);
    expect(await api.sharedCheck(token)).toBeDefined();

    const right = { password: 'correct horse battery' };
    const done = await auth.handler(request('POST', '/api/auth/delete-user', right, owner));
    expect(done.status).toBe(200);
    expect(await api.sharedCheck(token)).toBeUndefined();
    expect((await read(other, kept)).status).toBe(200);
    expect(
      await errorOf(await api.listChecks(request('GET', '/api/checks', undefined, owner))),
    ).toEqual([401, 'signed-out']);
  });

  it('keeps the account, and says why, when its data cannot be deleted', async () => {
    const reasons = [new ApiError('last-supervisor'), new Error('secret database address')];
    const own = createAuth({
      database: memoryAuthDatabase(),
      secret: 'a secret that is only used in tests',
      siteUrl: SITE,
      limitRequests: false,
      onDeleteUser: async () => {
        const reason = reasons.shift();
        if (reason) throw reason;
      },
    });
    const body = { name: 'a', email: 'a@example.com', password: 'correct horse battery' };
    const made = await own.handler(request('POST', '/api/auth/sign-up/email', body));
    const headers = { cookie: made.headers.getSetCookie().join('; ') };
    const { password } = body;
    const remove = () =>
      own.handler(request('POST', '/api/auth/delete-user', { password }, headers));

    const refused = await remove();
    expect([refused.status, await refused.text()]).toEqual([
      409,
      expect.stringContaining('someone else a supervisor'),
    ]);
    const broken = await remove().then(
      (response) => response.text(),
      () => 'no answer',
    );
    expect(broken).not.toContain('secret');
    // The account was still there both times.
    expect((await remove()).status).toBe(200);
  });

  it('needs a password of ten letters or more, and keeps it only as a hash', async () => {
    const database = memoryAuthDatabase();
    const own = createAuth({
      database,
      secret: 'a secret that is only used in tests',
      siteUrl: SITE,
      limitRequests: false,
      onDeleteUser: async () => {},
    });
    const send = (password: string) =>
      own.handler(
        request('POST', '/api/auth/sign-up/email', { name: 'a', email: 'a@example.com', password }),
      );
    expect((await send('too short')).status).toBe(400);
    expect((await send('long enough now')).status).toBe(200);
    expect(JSON.stringify(database.tables)).not.toContain('long enough now');
  });

  it('slows down someone who tries many passwords', async () => {
    const own = createAuth({
      database: memoryAuthDatabase(),
      secret: 'a secret that is only used in tests',
      siteUrl: SITE,
      limitRequests: true,
      onDeleteUser: async () => {},
    });
    const attempt = async () => {
      const body = { email: 'a@example.com', password: 'guess guess guess' };
      const from = { 'x-forwarded-for': '203.0.113.7' };
      return (await own.handler(request('POST', '/api/auth/sign-in/email', body, from))).status;
    };
    const answers: number[] = [];
    for (let i = 0; i < 8; i++) answers.push(await attempt());
    expect(answers[0]).toBe(401);
    expect(answers.at(-1)).toBe(429);
  });
});

it('says the service is unavailable when the database is down, without the reason', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const user = await signUp('a@example.com');
  vi.spyOn(store, 'listChecks').mockRejectedValue(new Error('mongodb://secret-host refused'));
  const response = await api.listChecks(request('GET', '/api/checks', undefined, user));
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain('secret-host');
  expect(log).toHaveBeenCalled();
});
