import { beforeEach, describe, expect, it } from 'vitest';
import type { Role } from '../../src/inspections/types';
import { createAuth, memoryAuthDatabase } from '../../src/server/auth';
import { memoryStore } from '../../src/server/store';
import { createTeamApi, LIMITS, type TeamApi } from '../../src/server/team-api';
import { FORMER, memoryTeamStore, type Member, type TeamStore } from '../../src/server/team-store';
import { goodLabel, PACKED_ON, present } from '../rules/helpers';

const SITE = 'http://localhost:3000';
const DAY = 86_400_000;
const PASSWORD = 'correct horse battery';
const everything = { words: [] };

let teams: TeamStore;
let auth: ReturnType<typeof createAuth>;
let api: TeamApi;
let now: Date;

beforeEach(() => {
  now = new Date('2026-12-24T10:00:00Z');
  teams = memoryTeamStore();
  auth = createAuth({
    database: memoryAuthDatabase(),
    secret: 'a secret that is only used in tests',
    siteUrl: SITE,
    limitRequests: false,
    onDeleteUser: (userId) => api.forgetUser(userId),
  });
  api = createTeamApi({ auth, store: memoryStore(), teams, now: () => now });
});

type Handler = (request: Request, id: string) => Promise<Response>;
const request = (cookie: string, body?: unknown, headers: HeadersInit = {}) =>
  new Request(`${SITE}/api`, {
    method: 'POST',
    headers: { host: 'localhost:3000', origin: SITE, ...(cookie && { cookie }), ...headers },
    ...(body !== undefined && {
      body: body instanceof Uint8Array ? new Uint8Array(body) : JSON.stringify(body),
    }),
  });

class Person {
  private constructor(
    readonly cookie: string,
    readonly id: string,
  ) {}
  static async signUp(email: string) {
    const response = await auth.handler(
      new Request(`${SITE}/api/auth/sign-up/email`, {
        method: 'POST',
        headers: { origin: SITE, 'content-type': 'application/json' },
        body: JSON.stringify({ name: email, email, password: PASSWORD }),
      }),
    );
    const cookie = response.headers.getSetCookie().map((line) => line.split(';')[0]);
    const { user } = (await response.json()) as { user: { id: string } };
    return new Person(cookie.join('; '), user.id);
  }
  /** Sends a request. Gives the answer, or the status and code of the problem. */
  async send(handler: Handler, body?: unknown, id = ''): Promise<unknown> {
    const response = await handler(request(this.cookie, body), id);
    const text = await response.text();
    const answer = text ? (JSON.parse(text) as { error?: { code: string } }) : null;
    return answer?.error ? `${response.status} ${answer.error.code}` : answer;
  }
  async member(): Promise<Member> {
    const team = await api.teamFor(this.id);
    if (!team) throw new Error('not in a team');
    return team.member;
  }
}

async function newTeam() {
  const boss = await Person.signUp('boss@example.com');
  await boss.send(api.createTeam, { team: 'Pune office', name: 'Meera' });
  return boss;
}
async function invite(boss: Person, role: Role = 'inspector') {
  return ((await boss.send(api.createInvite, { role })) as { token: string }).token;
}
async function join(boss: Person, email: string, role: Role = 'inspector') {
  const person = await Person.signUp(email);
  const token = await invite(boss, role);
  expect(await person.send(api.joinTeam, { token, name: email.split('@')[0] })).toMatchObject({});
  return person;
}

const badLabel = () => goodLabel({ unitPrice: { state: 'missing' }, mrp: { state: 'missing' } });
const draft = (changes: object = {}) => ({
  name: 'Dishwash 500 g',
  packedOn: PACKED_ON,
  facts: badLabel(),
  maker: '',
  shop: 'Shop 4, Main Road',
  place: 'Pune',
  notes: 'On the lower shelf',
  ...changes,
});
const record = async (person: Person, changes: object = {}) =>
  ((await person.send(api.recordInspection, draft(changes))) as { id: string }).id;
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

describe('a team', () => {
  it('makes its founder the supervisor', async () => {
    const boss = await newTeam();
    expect(await api.teamFor(boss.id)).toMatchObject({
      name: 'Pune office',
      member: { name: 'Meera', role: 'supervisor' },
    });
    expect(await boss.send(api.createTeam, { team: 'Second', name: 'Meera' })).toBe('409 has-team');
    expect(await boss.send(api.createTeam, { team: ' ', name: 'Meera' })).toBe('400 invalid');
  });

  it('answers nobody who is signed out, from another site, or without a team', async () => {
    const stranger = await Person.signUp('s@example.com');
    expect(await stranger.send(api.recordInspection, draft())).toBe('409 no-team');
    expect((await api.recordInspection(request('', draft()))).status).toBe(401);
    const headers = { 'sec-fetch-site': 'cross-site' };
    expect((await api.createTeam(request(stranger.cookie, {}, headers))).status).toBe(403);
    expect(await api.teamFor(stranger.id)).toBeUndefined();
  });

  it('lets people in with an invite that works once, for a week', async () => {
    const boss = await newTeam();
    const token = await invite(boss);
    expect(await api.inviteFor(token)).toEqual({ team: 'Pune office', role: 'inspector' });
    const [first, second] = [
      await Person.signUp('first@example.com'),
      await Person.signUp('second@example.com'),
    ];
    await first.send(api.joinTeam, { token, name: 'Asha' });
    expect(await first.member()).toMatchObject({ name: 'Asha', role: 'inspector' });
    expect(await second.send(api.joinTeam, { token, name: 'Ravi' })).toBe('404 not-found');
    expect(await api.inviteFor(token)).toBeUndefined();

    const late = await invite(boss);
    now = new Date(now.getTime() + 7 * DAY);
    expect(await api.inviteFor(late)).toBeUndefined();
    expect(await second.send(api.joinTeam, { token: late, name: 'Ravi' })).toBe('404 not-found');
    expect(await second.send(api.joinTeam, { token: 'x', name: 'Ravi' })).toBe('404 not-found');
    expect(await first.send(api.joinTeam, { token: late, name: 'Asha' })).toBe('409 has-team');
  });

  it('shows invites to supervisors only, without their secret, and can take them back', async () => {
    const boss = await newTeam();
    const asha = await join(boss, 'asha@example.com');
    const token = await invite(boss, 'supervisor');
    const { members, invites } = await api.peopleFor(await boss.member());
    expect(members.map(({ name }) => name)).toEqual(['Meera', 'asha']);
    expect(invites).toHaveLength(1);
    expect(JSON.stringify(invites)).not.toContain(token);
    expect((await api.peopleFor(await asha.member())).invites).toEqual([]);

    const id = invites[0]?.id ?? '';
    expect(await asha.send(api.createInvite, { role: 'supervisor' })).toBe('403 not-allowed');
    expect(await asha.send(api.deleteInvite, undefined, id)).toBe('403 not-allowed');
    expect(await boss.send(api.deleteInvite, undefined, id)).toBeNull();
    expect(await boss.send(api.deleteInvite, undefined, id)).toBe('404 not-found');
    expect(await api.inviteFor(token)).toBeUndefined();
  });

  it('stops at its largest size, and keeps the invite', async () => {
    const boss = await newTeam();
    const { teamId } = await boss.member();
    for (let i = 1; i < LIMITS.members; i++) {
      await teams.addMember({ id: `m${i}`, teamId, name: 'x', role: 'inspector', joinedAt: now });
    }
    const token = await invite(boss);
    const person = await Person.signUp('late@example.com');
    expect(await person.send(api.joinTeam, { token, name: 'Late' })).toBe('409 team-full');
    expect(await api.inviteFor(token)).toBeDefined();
  });

  it('always keeps a supervisor', async () => {
    const boss = await newTeam();
    const asha = await join(boss, 'asha@example.com');
    const outsider = await Person.signUp('o@example.com');
    await outsider.send(api.createTeam, { team: 'Other', name: 'O' });

    expect(await boss.send(api.changeRole, { role: 'inspector' }, boss.id)).toBe(
      '409 last-supervisor',
    );
    expect(await boss.send(api.removeMember, undefined, boss.id)).toBe('409 last-supervisor');
    expect(await asha.send(api.changeRole, { role: 'supervisor' }, asha.id)).toBe(
      '403 not-allowed',
    );
    expect(await asha.send(api.removeMember, undefined, boss.id)).toBe('403 not-allowed');
    expect(await boss.send(api.changeRole, { role: 'supervisor' }, outsider.id)).toBe(
      '404 not-found',
    );
    expect(await boss.send(api.removeMember, undefined, outsider.id)).toBe('404 not-found');

    expect(await boss.send(api.changeRole, { role: 'supervisor' }, asha.id)).toBeNull();
    expect(await boss.send(api.removeMember, undefined, boss.id)).toBeNull();
    expect(await api.teamFor(boss.id)).toBeUndefined();
    expect((await asha.member()).role).toBe('supervisor');
  });
});

describe('recording an inspection', () => {
  it('works out the result itself, and fills in the maker from the label', async () => {
    const boss = await newTeam();
    const id = await record(boss);
    expect(await api.inspectionFor(await boss.member(), id)).toMatchObject({
      product: 'Dishwash 500 g',
      maker: 'Kaveri Home Care Pvt Ltd',
      shop: 'Shop 4, Main Road',
      outcome: 'fail',
      failed: ['LG-09', 'LG-10'],
      status: 'open',
      inspectorName: 'Meera',
      history: [{ kind: 'recorded', by: 'Meera', text: 'On the lower shelf', at: now }],
    });
    const passed = await record(boss, { facts: goodLabel(), maker: 'Brand X' });
    expect(await api.inspectionFor(await boss.member(), passed)).toMatchObject({
      maker: 'Brand X',
      outcome: 'pass',
      status: 'no-action',
    });
  });

  it('names the importer for an import, and nobody when the name is not known', async () => {
    const boss = await newTeam();
    const facts = goodLabel({ importer: present({ name: 'Sona Traders', address: 'Pune' }) });
    facts.product.imported = true;
    const [imported, unknown] = [
      await record(boss, { facts }),
      await record(boss, { facts: goodLabel({ maker: { state: 'unknown' } }) }),
    ];
    const member = await boss.member();
    expect((await api.inspectionFor(member, imported))?.maker).toBe('Sona Traders');
    expect((await api.inspectionFor(member, unknown))?.maker).toBe('');
  });

  it('keeps products that the rules do not cover, and refuses what makes no sense', async () => {
    const boss = await newTeam();
    const medicine = goodLabel({}, { category: 'unsupported' });
    const id = await record(boss, { facts: medicine });
    expect(await api.inspectionFor(await boss.member(), id)).toMatchObject({
      outcome: 'not-checked',
      failed: [],
      status: 'no-action',
    });
    const noPanel = { ...goodLabel(), panel: null };
    expect(await boss.send(api.recordInspection, draft({ facts: noPanel }))).toBe('400 invalid');
    expect(await boss.send(api.recordInspection, draft({ outcome: 'pass' }))).toBe('400 invalid');
  });

  it('links inspections of the same product, within what a person may see', async () => {
    const boss = await newTeam();
    const [asha, ravi] = [
      await join(boss, 'asha@example.com'),
      await join(boss, 'ravi@example.com'),
    ];
    const barcode = '8 901234 567890';
    const [first, second, his] = [
      await record(asha, { barcode }),
      await record(asha, { barcode: '8901234567890', shop: 'Shop 9' }),
      await record(ravi, { barcode }),
    ];
    await record(asha);
    const others = async (person: Person, id: string) => {
      const member = await person.member();
      const item = await api.inspectionFor(member, id);
      if (!item) throw new Error('not found');
      return (await api.sameProduct(member, item)).map((row) => row.id).sort();
    };
    expect(await others(asha, first)).toEqual([second]);
    expect(await others(ravi, his)).toEqual([]);
    expect(await others(boss, his)).toEqual([first, second].sort());
    const member = await asha.member();
    expect((await api.inspectionFor(member, first))?.barcode).toBe('8901234567890');
    const found = await api.listFor(member, { words: ['8901234567890'] });
    expect(found.rows).toHaveLength(2);
  });

  it('works without a barcode, and refuses one with a wrong digit', async () => {
    const boss = await newTeam();
    const id = await record(boss);
    const member = await boss.member();
    const item = await api.inspectionFor(member, id);
    expect(item).not.toHaveProperty('barcode');
    expect(item && (await api.sameProduct(member, item))).toEqual([]);
    const wrong = draft({ barcode: '8901234567894' });
    expect(await boss.send(api.recordInspection, wrong)).toBe('400 invalid');
  });

  it('stops when the team is full', async () => {
    const boss = await newTeam();
    teams.countInspections = async () => LIMITS.inspections;
    expect(await boss.send(api.recordInspection, draft())).toBe('409 team-full');
  });
});

describe('roles', () => {
  it('shows an inspector their own work, and a supervisor everything', async () => {
    const boss = await newTeam();
    const [asha, ravi] = [
      await join(boss, 'asha@example.com'),
      await join(boss, 'ravi@example.com'),
    ];
    const [hers, his] = [await record(asha), await record(ravi)];
    const seen = async (person: Person) =>
      (await api.rowsFor(await person.member(), everything)).map(({ id }) => id).sort();
    expect(await seen(asha)).toEqual([hers]);
    expect(await seen(ravi)).toEqual([his]);
    expect(await seen(boss)).toEqual([hers, his].sort());
    expect(await api.inspectionFor(await asha.member(), his)).toBeUndefined();

    expect(await asha.send(api.addNote, { text: 'Seen again' }, his)).toBe('404 not-found');
    expect(await asha.send(api.addNote, { text: 'Seen again' }, hers)).toBeNull();
    expect(await asha.send(api.changeStatus, { status: 'resolved', text: '' }, hers)).toBe(
      '403 not-allowed',
    );
    expect(await asha.send(api.deleteInspection, undefined, hers)).toBe('403 not-allowed');
  });

  it('lets a supervisor decide, and writes down who did what', async () => {
    const boss = await newTeam();
    const asha = await join(boss, 'asha@example.com');
    const id = await record(asha);
    const change = { status: 'notice-sent', text: 'Letter 14' };
    expect(await boss.send(api.changeStatus, change, id)).toBeNull();
    expect(await boss.send(api.changeStatus, change, 'nothing')).toBe('404 not-found');
    const found = await api.inspectionFor(await asha.member(), id);
    expect(found?.status).toBe('notice-sent');
    expect(found?.history.at(-1)).toMatchObject({ ...change, by: 'Meera', kind: 'status' });
    expect(await boss.send(api.deleteInspection, undefined, id)).toBeNull();
    expect(await boss.send(api.deleteInspection, undefined, id)).toBe('404 not-found');
  });

  it('keeps teams apart', async () => {
    const boss = await newTeam();
    const id = await record(boss);
    const other = await Person.signUp('other@example.com');
    await other.send(api.createTeam, { team: 'Other', name: 'O' });
    expect(await api.inspectionFor(await other.member(), id)).toBeUndefined();
    expect(await other.send(api.addNote, { text: 'x' }, id)).toBe('404 not-found');
    expect(await other.send(api.deleteInspection, undefined, id)).toBe('404 not-found');
    expect(await other.send(api.addPhoto, JPEG, id)).toBe('404 not-found');
  });
});

describe('photos', () => {
  const read = async (person: Person, id: string) =>
    api.readPhoto(new Request(`${SITE}/api`, { headers: { cookie: person.cookie } }), id);

  it('shows a photo to those who may see its inspection', async () => {
    const boss = await newTeam();
    const [asha, ravi] = [
      await join(boss, 'asha@example.com'),
      await join(boss, 'ravi@example.com'),
    ];
    const inspection = await record(asha);
    const { id } = (await asha.send(api.addPhoto, JPEG, inspection)) as { id: string };
    for (const person of [asha, boss]) {
      const response = await read(person, id);
      expect(response.headers.get('content-type')).toBe('image/jpeg');
      expect(response.headers.get('cache-control')).toContain('private');
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(JPEG);
    }
    expect((await read(ravi, id)).status).toBe(404);
    expect((await read(boss, 'nothing')).status).toBe(404);
    expect(await ravi.send(api.addPhoto, JPEG, inspection)).toBe('404 not-found');
  });

  it('refuses what is not a small JPEG', async () => {
    const boss = await newTeam();
    const id = await record(boss);
    const page = new TextEncoder().encode('<script>alert(1)</script>');
    expect(await boss.send(api.addPhoto, page, id)).toBe('400 invalid');
    const large = new Uint8Array(LIMITS.photoBytes + 1);
    large.set(JPEG);
    expect(await boss.send(api.addPhoto, large, id)).toBe('413 too-large');
  });

  it('stops at six photos, and when there is no more room', async () => {
    const boss = await newTeam();
    const id = await record(boss);
    for (let i = 0; i < LIMITS.photosEach; i++) {
      expect(await boss.send(api.addPhoto, JPEG, id)).toHaveProperty('id');
    }
    expect(await boss.send(api.addPhoto, JPEG, id)).toBe('404 not-found');
    teams.countPhotos = async (teamId) => (teamId ? 0 : LIMITS.photosInAll);
    expect(await boss.send(api.addPhoto, JPEG, id)).toBe('409 team-full');
  });
});

describe('a list', () => {
  it('comes in pages, and finds by words', async () => {
    const boss = await newTeam();
    for (let i = 0; i < 21; i++) await record(boss, { name: `Soap ${i}` });
    const member = await boss.member();
    const first = await api.listFor(member, everything);
    expect(first.rows).toHaveLength(20);
    const second = await api.listFor(member, everything, first.next);
    expect(second.rows).toHaveLength(1);
    expect(second.next).toBeUndefined();
    expect((await api.listFor(member, { words: ['soap', '20'] })).rows).toHaveLength(1);
  });
});

describe('files', () => {
  const get = (person: Person, query = '') =>
    new Request(`${SITE}/api${query}`, { headers: { cookie: person.cookie } });

  it('gives an inspection as a Word file, only to those who may see it', async () => {
    const boss = await newTeam();
    const asha = await join(boss, 'asha@example.com');
    const id = await record(boss);
    await boss.send(api.addPhoto, JPEG, id);
    const response = await api.readReport(get(boss), id);
    expect(response.headers.get('content-disposition')).toBe(
      'attachment; filename="dishwash-500-g.docx"',
    );
    expect(await response.text()).toMatch(/^PK[^]*Pune office/);
    expect((await api.readReport(get(asha), id)).status).toBe(404);
  });

  it('gives the filtered list as an Excel file, only with own work', async () => {
    const boss = await newTeam();
    const asha = await join(boss, 'asha@example.com');
    await record(boss, { name: 'Boss soap' });
    await record(asha, { name: 'Asha soap' });
    await record(asha, { name: 'Asha oil' });
    const read = async (person: Person, query?: string) => {
      const response = await api.exportInspections(get(person, query));
      expect(response.headers.get('content-disposition')).toContain('inspections-2026-12-24.xlsx');
      return (await response.text()).match(/(?:Boss|Asha) (?:soap|oil)/g);
    };
    expect(new Set(await read(boss))).toEqual(new Set(['Asha oil', 'Asha soap', 'Boss soap']));
    expect(new Set(await read(asha, '?q=soap'))).toEqual(new Set(['Asha soap']));
  });
});

describe('deleting an account', () => {
  const deleteAccount = (person: Person) =>
    auth.handler(
      new Request(`${SITE}/api/auth/delete-user`, {
        method: 'POST',
        headers: { origin: SITE, 'content-type': 'application/json', cookie: person.cookie },
        body: JSON.stringify({ password: PASSWORD }),
      }),
    );

  it('waits until a team has another supervisor, and says so', async () => {
    const boss = await newTeam();
    const asha = await join(boss, 'asha@example.com');
    const refused = await deleteAccount(boss);
    expect(refused.status).toBe(409);
    expect(await refused.text()).toContain('Make someone else a supervisor first');
    expect(await api.teamFor(boss.id)).toBeDefined();

    await boss.send(api.changeRole, { role: 'supervisor' }, asha.id);
    const id = await record(boss);
    expect((await deleteAccount(boss)).status).toBe(200);
    const kept = await api.inspectionFor(await asha.member(), id);
    expect(kept).toMatchObject({ inspectorName: FORMER, history: [{ by: FORMER, byId: null }] });
    expect(JSON.stringify(kept)).not.toContain('Meera');
  });

  it('takes the team along when nobody else is in it', async () => {
    const boss = await newTeam();
    const { teamId } = await boss.member();
    await boss.send(api.addPhoto, JPEG, await record(boss));
    expect((await deleteAccount(boss)).status).toBe(200);
    expect(await teams.findTeam(teamId)).toBeUndefined();
    expect(await teams.countInspections(teamId)).toBe(0);
    expect(await teams.countPhotos(teamId)).toBe(0);
  });
});
