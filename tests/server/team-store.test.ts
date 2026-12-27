import { randomBytes } from 'node:crypto';
import { MongoClient, type Db } from 'mongodb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { searchable } from '../../src/inspections/filter';
import type { HistoryEntry, Inspection } from '../../src/inspections/types';
import { checkLabel } from '../../src/core/rules';
import { mongoTeamStore, prepareTeams } from '../../src/server/mongo-team-store';
import {
  FORMER,
  memoryTeamStore,
  type Member,
  type Photo,
  type TeamStore,
} from '../../src/server/team-store';
import { goodLabel, PACKED_ON } from '../rules/helpers';

/** Set this to test with a real database. A new one is made for each run, and deleted after. */
const uri = process.env.MONGODB_TEST_URI;
let client: MongoClient | undefined;
let db: Db | undefined;

beforeAll(async () => {
  if (!uri) return;
  client = await new MongoClient(uri, { serverSelectionTimeoutMS: 5000 }).connect();
  db = client.db(`labelgauge-test-${randomBytes(6).toString('hex')}`);
  await prepareTeams(db);
});
afterAll(async () => {
  await db?.dropDatabase();
  await client?.close();
});

const at = (second: number) => new Date(Date.UTC(2030, 0, 1, 0, 0, second));
const id = () => randomBytes(12).toString('hex');
const everything = { words: [] };
const member = (changes: Partial<Member> = {}): Member => ({
  id: id(),
  teamId: id(),
  name: 'Asha',
  role: 'inspector',
  joinedAt: at(0),
  ...changes,
});
const entry = (byId: string, text = ''): HistoryEntry => ({
  at: at(0),
  byId,
  by: 'Asha',
  kind: 'note',
  text,
});
const inspection = (changes: Partial<Inspection> = {}): Inspection => {
  const inspectorId = changes.inspectorId ?? id();
  const item: Inspection = {
    id: id(),
    teamId: id(),
    inspectorId,
    inspectorName: 'Asha',
    createdAt: at(0),
    product: 'Soap',
    maker: 'Kaveri (Home) Care',
    shop: 'Shop 4',
    place: 'Pune',
    source: 'artwork',
    facts: goodLabel(),
    result: checkLabel(goodLabel(), PACKED_ON),
    outcome: 'pass',
    failed: [],
    barcode: '8901234567890',
    status: 'open',
    photos: [],
    history: [entry(inspectorId)],
    search: '',
    ...changes,
  };
  return { ...item, search: searchable(item.product, item.maker, item.shop, item.place) };
};
const photoOf = ({ id: inspectionId, teamId }: Inspection): Photo => ({
  id: id(),
  teamId,
  inspectionId,
  bytes: 3,
  data: new Uint8Array([255, 216, 255]),
});

const stores: [name: string, make: () => TeamStore][] = [['memory', memoryTeamStore]];
if (uri) stores.push(['MongoDB', () => mongoTeamStore(db as Db)]);

describe.each(stores)('%s team store', (_, make) => {
  it('keeps a person in one team only', async () => {
    const store = make();
    const team = { id: id(), name: 'Pune office', createdAt: at(0) };
    const founder = member({ teamId: team.id, role: 'supervisor' });
    expect(await store.addTeam(team, founder)).toBe(true);
    expect(await store.addTeam({ ...team, id: id() }, founder)).toBe(false);
    expect(await store.addMember({ ...founder, teamId: id() })).toBe(false);
    expect(await store.findTeam(team.id)).toEqual(team);
    expect(await store.findMember(founder.id)).toEqual(founder);
    expect(await store.findMember(id())).toBeUndefined();
  });

  it('changes and removes members of the named team only', async () => {
    const store = make();
    const teamId = id();
    const [late, early] = [member({ teamId, joinedAt: at(9) }), member({ teamId })];
    for (const item of [late, early, member()]) await store.addMember(item);
    expect((await store.listMembers(teamId)).map((item) => item.id)).toEqual([early.id, late.id]);
    expect(await store.setRole(id(), late.id, 'supervisor')).toBe(false);
    expect(await store.setRole(teamId, late.id, 'supervisor')).toBe(true);
    expect((await store.findMember(late.id))?.role).toBe('supervisor');
    expect(await store.removeMember(id(), late.id)).toBe(false);
    expect(await store.removeMember(teamId, late.id)).toBe(true);
    expect(await store.listMembers(teamId)).toHaveLength(1);
  });

  it('lets an invite be used once, before it expires', async () => {
    const store = make();
    const teamId = id();
    const invite = {
      id: id(),
      teamId,
      role: 'inspector' as const,
      tokenHash: id(),
      createdAt: at(0),
      expiresAt: at(5),
    };
    const other = { ...invite, id: id(), tokenHash: id() };
    await store.addInvite(invite);
    await store.addInvite(other);
    expect(await store.listInvites(teamId, at(1))).toHaveLength(2);
    expect(await store.listInvites(teamId, at(5))).toEqual([]);
    expect(await store.takeInvite(invite.tokenHash, at(5))).toBeUndefined();
    const taken = await Promise.all([1, 2, 3].map(() => store.takeInvite(invite.tokenHash, at(1))));
    expect(taken.filter(Boolean)).toEqual([invite]);
    expect(await store.deleteInvite(id(), other.id)).toBe(false);
    expect(await store.deleteInvite(teamId, other.id)).toBe(true);
    expect(await store.findInvite(other.tokenHash, at(1))).toBeUndefined();
  });

  it('shows an inspection to its team, and to its inspector within the team', async () => {
    const store = make();
    const item = inspection();
    const { teamId, inspectorId } = item as Inspection & { inspectorId: string };
    await store.addInspection(item);
    expect(await store.findInspection({ teamId }, item.id)).toEqual(item);
    expect(await store.findInspection({ teamId, inspectorId }, item.id)).toEqual(item);
    for (const scope of [{ teamId: id() }, { teamId, inspectorId: id() }]) {
      expect(await store.findInspection(scope, item.id)).toBeUndefined();
      expect(await store.listInspections(scope, everything, 10)).toEqual([]);
      expect(await store.changeInspection(scope, item.id, entry(id()))).toBe(false);
      expect(await store.addPhoto(scope, photoOf(item), entry(id()), 6)).toBe(false);
      expect(await store.deleteInspection(scope, item.id)).toBe(false);
    }
    expect(await store.countPhotos(teamId)).toBe(0);
    expect(await store.findInspection({ teamId }, item.id)).toEqual(item);
  });

  it('lists the newest first, page by page, without the large parts', async () => {
    const store = make();
    const teamId = id();
    for (const second of [3, 1, 2, 2]) {
      await store.addInspection(inspection({ teamId, createdAt: at(second) }));
    }
    const all = await store.listInspections({ teamId }, everything, 10);
    expect(all.map(({ createdAt }) => createdAt)).toEqual([3, 2, 2, 1].map(at));
    expect(Object.keys(all[0] ?? {})).not.toEqual(expect.arrayContaining(['facts']));
    expect(await store.listInspections({ teamId }, everything, 2, all[1])).toEqual(all.slice(2));
    expect(await store.countInspections(teamId)).toBe(4);
  });

  it('finds by words, result, status, inspector and date', async () => {
    const store = make();
    const teamId = id();
    const soap = inspection({ teamId, createdAt: at(1) });
    const oil = inspection({
      teamId,
      product: 'Hair Oil',
      barcode: '96385074',
      place: 'Nashik',
      outcome: 'fail',
      failed: ['LG-09', 'LG-12'],
      status: 'notice-sent',
      createdAt: at(5),
    });
    await store.addInspection(soap);
    await store.addInspection(oil);
    const find = async (filter: object) =>
      (await store.listInspections({ teamId }, { words: [], ...filter }, 10)).map(
        ({ product }) => product,
      );
    expect(await find({ words: ['kaveri', '(home)'] })).toEqual(['Hair Oil', 'Soap']);
    expect(await find({ words: ['kaveri', 'nashik'] })).toEqual(['Hair Oil']);
    expect(await find({ words: ['.*'] })).toEqual([]);
    expect(await find({ barcode: '8901234567890' })).toEqual(['Soap']);
    expect(await find({ outcome: 'fail' })).toEqual(['Hair Oil']);
    expect(await find({ rule: 'LG-12' })).toEqual(['Hair Oil']);
    expect(await find({ status: 'open' })).toEqual(['Soap']);
    expect(await find({ inspectorId: soap.inspectorId })).toEqual(['Soap']);
    expect(await find({ from: at(5) })).toEqual(['Hair Oil']);
    expect(await find({ before: at(5) })).toEqual(['Soap']);
    // Asking for someone else's work never widens what an inspector sees.
    const own = { teamId, inspectorId: soap.inspectorId as string };
    const others = { words: [], inspectorId: oil.inspectorId as string };
    for (const { product } of await store.listInspections(own, others, 10)) {
      expect(product).toBe('Soap');
    }
  });

  it('adds to the history and changes the status', async () => {
    const store = make();
    const item = inspection();
    const { teamId } = item;
    await store.addInspection(item);
    const [note, change] = [entry(id(), 'Called the maker'), entry(id(), 'Fixed')];
    expect(await store.changeInspection({ teamId }, item.id, note)).toBe(true);
    expect(await store.changeInspection({ teamId }, item.id, change, 'resolved')).toBe(true);
    expect(await store.findInspection({ teamId }, item.id)).toMatchObject({
      status: 'resolved',
      history: [...item.history, note, change],
    });
  });

  it('keeps photos up to a limit, and deletes them with their inspection', async () => {
    const store = make();
    const item = inspection();
    const { teamId } = item;
    await store.addInspection(item);
    const photos = [1, 2, 3].map(() => photoOf(item));
    const added = await Promise.all(
      photos.map((photo) => store.addPhoto({ teamId }, photo, entry(id()), 2)),
    );
    expect(added.filter(Boolean)).toHaveLength(2);
    const kept = photos[added.indexOf(true)] as Photo;
    expect(await store.findPhoto(teamId, kept.id)).toEqual(kept);
    expect(await store.findPhoto(id(), kept.id)).toBeUndefined();
    expect(await store.countPhotos(teamId)).toBe(2);
    expect(await store.countPhotos()).toBeGreaterThanOrEqual(2);
    expect((await store.findInspection({ teamId }, item.id))?.photos).toHaveLength(2);
    expect(await store.deleteInspection({ teamId }, item.id)).toBe(true);
    expect(await store.countPhotos(teamId)).toBe(0);
  });

  it('deletes a whole team, and nothing of another', async () => {
    const store = make();
    const teams = [id(), id()] as const;
    const items = teams.map((teamId) => inspection({ teamId }));
    for (const [i, teamId] of teams.entries()) {
      const item = items[i] as Inspection;
      await store.addTeam({ id: teamId, name: 'T', createdAt: at(0) }, member({ teamId }));
      await store.addInspection(item);
      await store.addPhoto({ teamId }, photoOf(item), entry(id()), 6);
    }
    const [gone, kept] = teams;
    await store.deleteTeam(gone);
    expect(await store.findTeam(gone)).toBeUndefined();
    expect(await store.listMembers(gone)).toEqual([]);
    expect(await store.countInspections(gone)).toBe(0);
    expect(await store.countPhotos(gone)).toBe(0);
    expect(await store.listMembers(kept)).toHaveLength(1);
    expect(await store.countPhotos(kept)).toBe(1);
  });

  it("takes a person's name off their work, and leaves the names of others", async () => {
    const store = make();
    const [me, other] = [id(), id()];
    const mine = inspection({ inspectorId: me, history: [entry(me), entry(other), entry(me)] });
    const theirs = inspection({ inspectorId: other, history: [entry(other), entry(me)] });
    await store.addInspection(mine);
    await store.addInspection(theirs);
    await store.forget(me);
    const after = [
      await store.findInspection({ teamId: mine.teamId }, mine.id),
      await store.findInspection({ teamId: theirs.teamId }, theirs.id),
    ];
    expect(after.map((item) => [item?.inspectorId, item?.inspectorName])).toEqual([
      [null, FORMER],
      [other, 'Asha'],
    ]);
    expect(after.map((item) => item?.history.map(({ by }) => by))).toEqual([
      [FORMER, 'Asha', FORMER],
      ['Asha', FORMER],
    ]);
    expect(JSON.stringify(after)).not.toContain(me);
  });
});
