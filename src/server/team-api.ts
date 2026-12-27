import { z } from 'zod';
import { readBarcode } from '../inspections/barcode';
import { dayOf, filterFrom, searchable, type InspectionFilter } from '../inspections/filter';
import {
  failedRules,
  firstStatus,
  makerOf,
  outcomeOf,
  ROLES,
  STATUSES,
  type HistoryEntry,
  type Inspection,
  type InspectionRow,
  type Role,
} from '../inspections/types';
import { checkLabel } from '../core/rules';
import {
  EXCEL_TYPE,
  fileNameFor,
  inspectionDocument,
  inspectionsWorkbook,
  WORD_TYPE,
} from '../reports/check-report';
import type { Auth } from './auth';
import { draftSchema } from './facts-schema';
import {
  ApiError,
  cursorFor,
  done,
  guardWith,
  hash,
  HOUR,
  isToken,
  json,
  limiterWith,
  newId,
  newToken,
  positionFrom,
  readBytes,
  readJson,
  resultOf,
  userFinder,
} from './http';
import type { Store } from './store';
import type { Member, Scope, TeamStore } from './team-store';

const INVITE_LIFETIME = 7 * 24 * HOUR;
const PAGE_SIZE = 20;
/** How many other inspections of the same product are shown with one. */
const SAME_PRODUCT = 10;
/** The most rows that a dashboard or a spreadsheet looks at. */
export const MOST_ROWS = 2_000;
const HOURLY = { team: 10, invite: 30, join: 20, record: 60, change: 200, photo: 240, export: 60 };
/** The free database holds 512 MB, and a photo is about 300 KB. */
export const LIMITS = {
  members: 50,
  inspections: MOST_ROWS,
  photosEach: 6,
  photosInTeam: 300,
  photosInAll: 1_200,
  photoBytes: 700_000,
};

const words = (most: number) => z.string().trim().max(most);
const name = words(80).min(1);
const role = z.enum(ROLES);

const SCHEMAS = {
  team: z.strictObject({ team: name, name }),
  invite: z.strictObject({ role }),
  join: z.strictObject({ token: z.string().max(100), name }),
  role: z.strictObject({ role }),
  inspection: draftSchema.extend({
    maker: words(200),
    // An installed app from before this existed does not send it.
    barcode: words(40)
      .refine((typed) => typed === '' || readBarcode(typed) !== undefined)
      .default(''),
    shop: words(200),
    place: words(200),
    notes: words(2_000),
  }),
  note: z.strictObject({ text: words(2_000).min(1) }),
  status: z.strictObject({ status: z.enum(STATUSES), text: words(2_000) }),
};

export interface TeamView {
  id: string;
  name: string;
  member: Member;
}

export type TeamApi = ReturnType<typeof createTeamApi>;

export function createTeamApi({
  auth,
  store,
  teams,
  now = () => new Date(),
}: {
  auth: Auth;
  store: Pick<Store, 'count'>;
  teams: TeamStore;
  now?: () => Date;
}) {
  const forUser = guardWith(userFinder(auth));
  const limitTo = limiterWith((key, until) => store.count(key, until), now);
  const limit = (action: keyof typeof HOURLY, userId: string) =>
    limitTo(action, userId, HOURLY[action]);

  const scopeOf = ({ id, teamId, role: own }: Member): Scope =>
    own === 'supervisor' ? { teamId } : { teamId, inspectorId: id };

  /** Runs a request for somebody who is in a team. */
  const forMember = <Args extends unknown[]>(
    handle: (member: Member, request: Request, ...args: Args) => Promise<Response>,
  ) =>
    forUser(async (userId, request, ...args: Args) => {
      const member = await teams.findMember(userId);
      if (!member) throw new ApiError('no-team');
      return handle(member, request, ...args);
    });
  const forSupervisor = <Args extends unknown[]>(
    handle: (member: Member, request: Request, ...args: Args) => Promise<Response>,
  ) =>
    forMember(async (member, request, ...args: Args) => {
      if (member.role !== 'supervisor') throw new ApiError('not-allowed');
      return handle(member, request, ...args);
    });

  const entry = (
    { id, name: by }: Member,
    kind: HistoryEntry['kind'],
    text: string,
  ): HistoryEntry => ({ at: now(), byId: id, by, kind, text });

  const isLastSupervisor = async ({ id, teamId, role: own }: Member) =>
    own === 'supervisor' &&
    !(await teams.listMembers(teamId)).some((other) => other.role === own && other.id !== id);

  /** Takes a person out. The last one takes the team along, and a team always keeps a supervisor. */
  const takeOut = async (member: Member) => {
    const others = (await teams.listMembers(member.teamId)).filter(({ id }) => id !== member.id);
    if (others.length === 0) return teams.deleteTeam(member.teamId);
    if (await isLastSupervisor(member)) throw new ApiError('last-supervisor');
    await teams.removeMember(member.teamId, member.id);
  };

  const memberOf = async (teamId: string, userId: string) => {
    const member = await teams.findMember(userId);
    if (member?.teamId !== teamId) throw new ApiError('not-found');
    return member;
  };

  const makeInvite = async (teamId: string, forRole: Role) => {
    const token = newToken();
    const createdAt = now();
    const expiresAt = new Date(createdAt.getTime() + INVITE_LIFETIME);
    const invite = { id: newId(), teamId, role: forRole, createdAt, expiresAt };
    await teams.addInvite({ ...invite, tokenHash: hash(token) });
    return { id: invite.id, role: forRole, createdAt, expiresAt, token };
  };

  /** Other inspections of the same product that this person may see, the newest first. */
  const sameProduct = async (member: Member, { id, barcode }: Inspection) => {
    if (!barcode) return [];
    const filter = { words: [], barcode };
    const found = await teams.listInspections(scopeOf(member), filter, SAME_PRODUCT + 1);
    return found.filter((row) => row.id !== id).slice(0, SAME_PRODUCT);
  };

  return {
    // For pages, which have looked up the member already.

    async teamFor(userId: string): Promise<TeamView | undefined> {
      const member = await teams.findMember(userId);
      const team = member && (await teams.findTeam(member.teamId));
      return team && { id: team.id, name: team.name, member };
    },

    async peopleFor({ teamId, role: own }: Member) {
      const members = await teams.listMembers(teamId);
      const invites = own === 'supervisor' ? await teams.listInvites(teamId, now()) : [];
      return {
        members,
        invites: invites.map(({ id, role: invited, expiresAt }) => ({
          id,
          role: invited,
          expiresAt,
        })),
      };
    },

    /** What an invite is for, before anyone accepts it. */
    async inviteFor(token: string): Promise<{ team: string; role: Role } | undefined> {
      const invite = isToken(token) ? await teams.findInvite(hash(token), now()) : undefined;
      const team = invite && (await teams.findTeam(invite.teamId));
      return team && { team: team.name, role: invite.role };
    },

    async listFor(member: Member, filter: InspectionFilter, cursor?: string) {
      const after = cursor === undefined ? undefined : positionFrom(cursor);
      const found = await teams.listInspections(scopeOf(member), filter, PAGE_SIZE + 1, after);
      const rows = found.slice(0, PAGE_SIZE);
      const last = rows.at(-1);
      return { rows, ...(found.length > PAGE_SIZE && last && { next: cursorFor(last) }) };
    },

    rowsFor: (member: Member, filter: InspectionFilter): Promise<InspectionRow[]> =>
      teams.listInspections(scopeOf(member), filter, MOST_ROWS),

    inspectionFor: (member: Member, id: string): Promise<Inspection | undefined> =>
      teams.findInspection(scopeOf(member), id),

    sameProduct,

    /** Removes everything that says who this person is, before their account goes. */
    async forgetUser(userId: string): Promise<void> {
      const member = await teams.findMember(userId);
      if (member) await takeOut(member);
      await teams.forget(userId);
    },

    createTeam: forUser(async (userId, request) => {
      const draft = await readJson(request, SCHEMAS.team);
      await limit('team', userId);
      const team = { id: newId(), name: draft.team, createdAt: now() };
      const founder: Member = {
        id: userId,
        teamId: team.id,
        name: draft.name,
        role: 'supervisor',
        joinedAt: now(),
      };
      if (!(await teams.addTeam(team, founder))) throw new ApiError('has-team');
      return json({ id: team.id }, 201);
    }),

    createInvite: forSupervisor(async ({ id, teamId }, request) => {
      const draft = await readJson(request, SCHEMAS.invite);
      await limit('invite', id);
      return json(await makeInvite(teamId, draft.role), 201);
    }),

    deleteInvite: forSupervisor(async ({ teamId }, _request, id: string) => {
      if (!(await teams.deleteInvite(teamId, id))) throw new ApiError('not-found');
      return done();
    }),

    joinTeam: forUser(async (userId, request) => {
      const { token, name: own } = await readJson(request, SCHEMAS.join);
      await limit('join', userId);
      if (await teams.findMember(userId)) throw new ApiError('has-team');
      const invited = isToken(token) ? await teams.findInvite(hash(token), now()) : undefined;
      if (!invited) throw new ApiError('not-found');
      if ((await teams.listMembers(invited.teamId)).length >= LIMITS.members) {
        throw new ApiError('team-full');
      }
      const invite = await teams.takeInvite(hash(token), now());
      if (!invite) throw new ApiError('not-found');
      const { teamId, role: given } = invite;
      const member: Member = { id: userId, teamId, name: own, role: given, joinedAt: now() };
      if (!(await teams.addMember(member))) throw new ApiError('has-team');
      return json({ id: teamId }, 201);
    }),

    changeRole: forSupervisor(async ({ teamId }, request, id: string) => {
      const draft = await readJson(request, SCHEMAS.role);
      const member = await memberOf(teamId, id);
      if (draft.role !== 'supervisor' && (await isLastSupervisor(member))) {
        throw new ApiError('last-supervisor');
      }
      await teams.setRole(teamId, id, draft.role);
      return done();
    }),

    /** A supervisor can remove anyone. Everyone can leave. */
    removeMember: forMember(async (own, _request, id: string) => {
      if (own.role !== 'supervisor' && own.id !== id) throw new ApiError('not-allowed');
      await takeOut(await memberOf(own.teamId, id));
      return done();
    }),

    recordInspection: forMember(async (member, request) => {
      const draft = await readJson(request, SCHEMAS.inspection);
      await limit('record', member.id);
      if ((await teams.countInspections(member.teamId)) >= LIMITS.inspections) {
        throw new ApiError('team-full');
      }
      const { name: product, packedOn, facts, shop, place, notes } = draft;
      const result = resultOf(() => checkLabel(facts, packedOn));
      const outcome = outcomeOf(result);
      const maker = draft.maker || makerOf(facts);
      const barcode = readBarcode(draft.barcode);
      const inspection: Inspection = {
        id: newId(),
        teamId: member.teamId,
        inspectorId: member.id,
        inspectorName: member.name,
        createdAt: now(),
        product,
        maker,
        ...(barcode && { barcode }),
        shop,
        place,
        source: facts.source,
        facts,
        result,
        outcome,
        failed: failedRules(result),
        status: firstStatus(outcome),
        photos: [],
        history: [entry(member, 'recorded', notes)],
        search: searchable(product, maker, shop, place, barcode ?? ''),
      };
      await teams.addInspection(inspection);
      return json({ id: inspection.id }, 201);
    }),

    addNote: forMember(async (member, request, id: string) => {
      const { text } = await readJson(request, SCHEMAS.note);
      await limit('change', member.id);
      const note = entry(member, 'note', text);
      if (!(await teams.changeInspection(scopeOf(member), id, note))) {
        throw new ApiError('not-found');
      }
      return done();
    }),

    changeStatus: forSupervisor(async (member, request, id: string) => {
      const { status, text } = await readJson(request, SCHEMAS.status);
      await limit('change', member.id);
      const change = { ...entry(member, 'status', text), status };
      if (!(await teams.changeInspection(scopeOf(member), id, change, status))) {
        throw new ApiError('not-found');
      }
      return done();
    }),

    deleteInspection: forSupervisor(async (member, _request, id: string) => {
      if (!(await teams.deleteInspection(scopeOf(member), id))) throw new ApiError('not-found');
      return done();
    }),

    addPhoto: forMember(async (member, request, inspectionId: string) => {
      const data = await readBytes(request, LIMITS.photoBytes);
      // The browser makes every photo a JPEG, which also leaves out where it was taken.
      if (!isJpeg(data)) throw new ApiError('invalid');
      await limit('photo', member.id);
      const { teamId } = member;
      const [inTeam, inAll] = await Promise.all([teams.countPhotos(teamId), teams.countPhotos()]);
      if (inTeam >= LIMITS.photosInTeam || inAll >= LIMITS.photosInAll) {
        throw new ApiError('team-full');
      }
      const photo = { id: newId(), teamId, inspectionId, bytes: data.length, data };
      const added = entry(member, 'photo', '');
      if (!(await teams.addPhoto(scopeOf(member), photo, added, LIMITS.photosEach))) {
        throw new ApiError('not-found');
      }
      return json({ id: photo.id }, 201);
    }),

    /** An inspection as a Word file, with its photos. */
    readReport: forMember(async (member, _request, id: string) => {
      const item = await teams.findInspection(scopeOf(member), id);
      if (!item) throw new ApiError('not-found');
      await limit('export', member.id);
      const [team, others, ...photos] = await Promise.all([
        teams.findTeam(member.teamId),
        sameProduct(member, item),
        ...item.photos.map((photo) => teams.findPhoto(member.teamId, photo.id)),
      ]);
      const data = photos.flatMap((photo) => (photo ? [photo.data] : []));
      const file = inspectionDocument(item, team?.name ?? '', data, others);
      return download(file, WORD_TYPE, fileNameFor(item.product, 'docx'));
    }),

    /** The inspections of a list as an Excel file. */
    exportInspections: forMember(async (member, request) => {
      await limit('export', member.id);
      const filter = filterFrom(new URL(request.url).searchParams);
      const rows = await teams.listInspections(scopeOf(member), filter, MOST_ROWS);
      return download(inspectionsWorkbook(rows), EXCEL_TYPE, `inspections-${dayOf(now())}.xlsx`);
    }),

    readPhoto: forMember(async (member, _request, id: string) => {
      const photo = await teams.findPhoto(member.teamId, id);
      const inspection = photo && (await teams.findInspection(scopeOf(member), photo.inspectionId));
      if (!inspection) throw new ApiError('not-found');
      return new Response(new Uint8Array(photo.data), {
        headers: {
          'content-type': 'image/jpeg',
          // A photo never changes, but it belongs to this team only.
          'cache-control': 'private, max-age=86400, immutable',
        },
      });
    }),
  };
}

const download = (file: Uint8Array<ArrayBuffer>, type: string, name: string) =>
  new Response(file, {
    headers: {
      'content-type': type,
      'content-disposition': `attachment; filename="${name}"`,
      'cache-control': 'private, no-store',
    },
  });

const isJpeg = (data: Uint8Array) => data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
