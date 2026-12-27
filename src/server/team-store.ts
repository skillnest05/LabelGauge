import { matches, type InspectionFilter } from '../inspections/filter';
import type {
  HistoryEntry,
  Inspection,
  InspectionRow,
  PhotoInfo,
  Role,
  Status,
} from '../inspections/types';
import type { Position } from './http';

export interface Team {
  id: string;
  name: string;
  createdAt: Date;
}

/** A person is in one team at most, so the account's id is also the id of the membership. */
export interface Member {
  id: string;
  teamId: string;
  name: string;
  role: Role;
  joinedAt: Date;
}

export interface Invite {
  id: string;
  teamId: string;
  role: Role;
  /** The invite's secret is shown once and never stored. */
  tokenHash: string;
  createdAt: Date;
  expiresAt: Date;
}

/** What one person may see: the whole team, or only what they recorded. */
export interface Scope {
  teamId: string;
  inspectorId?: string;
}

export interface Photo extends PhotoInfo {
  teamId: string;
  inspectionId: string;
  /** Always a JPEG. */
  data: Uint8Array;
}

export const FORMER = 'Former member';

/** Teams and their inspections. Each call names the team, so nothing can cross over. */
export interface TeamStore {
  /** False when the founder is in a team already. */
  addTeam(team: Team, founder: Member): Promise<boolean>;
  findTeam(id: string): Promise<Team | undefined>;
  /** Deletes the team with its members, invites, inspections and photos. */
  deleteTeam(id: string): Promise<void>;

  findMember(userId: string): Promise<Member | undefined>;
  /** False when this person is in a team already. */
  addMember(member: Member): Promise<boolean>;
  listMembers(teamId: string): Promise<Member[]>;
  setRole(teamId: string, userId: string, role: Role): Promise<boolean>;
  removeMember(teamId: string, userId: string): Promise<boolean>;

  addInvite(invite: Invite): Promise<void>;
  listInvites(teamId: string, now: Date): Promise<Invite[]>;
  findInvite(tokenHash: string, now: Date): Promise<Invite | undefined>;
  /** Finds an invite and uses it up, so that two people can never use the same one. */
  takeInvite(tokenHash: string, now: Date): Promise<Invite | undefined>;
  deleteInvite(teamId: string, id: string): Promise<boolean>;

  addInspection(inspection: Inspection): Promise<void>;
  findInspection(scope: Scope, id: string): Promise<Inspection | undefined>;
  /** Newest first, starting after `after`. */
  listInspections(
    scope: Scope,
    filter: InspectionFilter,
    limit: number,
    after?: Position,
  ): Promise<InspectionRow[]>;
  countInspections(teamId: string): Promise<number>;
  /** Adds to the history, and sets a new status if there is one. */
  changeInspection(
    scope: Scope,
    id: string,
    entry: HistoryEntry,
    status?: Status,
  ): Promise<boolean>;
  /** Deletes an inspection with its photos. */
  deleteInspection(scope: Scope, id: string): Promise<boolean>;

  /** False when the inspection is not there, or has `most` photos already. */
  addPhoto(scope: Scope, photo: Photo, entry: HistoryEntry, most: number): Promise<boolean>;
  findPhoto(teamId: string, id: string): Promise<Photo | undefined>;
  /** In one team, or in all of them. */
  countPhotos(teamId?: string): Promise<number>;

  /** Takes a person's name off everything they recorded. */
  forget(userId: string): Promise<void>;
}

export function rowOf(inspection: Inspection): InspectionRow {
  const { id, inspectorId, inspectorName, createdAt, product, maker } = inspection;
  const { barcode, shop, place, source, outcome, failed, status } = inspection;
  return {
    id,
    inspectorId,
    inspectorName,
    createdAt,
    product,
    maker,
    ...(barcode && { barcode }),
    shop,
    place,
    source,
    outcome,
    failed,
    status,
  };
}

/** Keeps everything in this process, for tests and for trying the app without a database. */
export function memoryTeamStore(): TeamStore {
  const teams = new Map<string, Team>();
  const members = new Map<string, Member>();
  const invites = new Map<string, Invite>();
  const inspections = new Map<string, Inspection>();
  const photos = new Map<string, Photo>();

  const isIn = (scope: Scope) => (item: Inspection) =>
    item.teamId === scope.teamId &&
    (scope.inspectorId === undefined || item.inspectorId === scope.inspectorId);
  const inside = (scope: Scope, id: string) => {
    const found = inspections.get(id);
    return found && isIn(scope)(found) ? found : undefined;
  };
  const remove = <T extends { id: string }>(from: Map<string, T>, which: (item: T) => boolean) => {
    for (const item of from.values()) if (which(item)) from.delete(item.id);
  };

  return {
    async addTeam(team, founder) {
      if (members.has(founder.id)) return false;
      teams.set(team.id, { ...team });
      members.set(founder.id, { ...founder });
      return true;
    },
    async findTeam(id) {
      return structuredClone(teams.get(id));
    },
    async deleteTeam(id) {
      teams.delete(id);
      for (const all of [members, invites, inspections, photos] as Map<
        string,
        { id: string; teamId: string }
      >[]) {
        remove(all, ({ teamId }) => teamId === id);
      }
    },

    async findMember(userId) {
      return structuredClone(members.get(userId));
    },
    async addMember(member) {
      if (members.has(member.id)) return false;
      members.set(member.id, { ...member });
      return true;
    },
    async listMembers(teamId) {
      return structuredClone(
        [...members.values()]
          .filter((member) => member.teamId === teamId)
          .sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime()),
      );
    },
    async setRole(teamId, userId, role) {
      const member = members.get(userId);
      if (member?.teamId !== teamId) return false;
      member.role = role;
      return true;
    },
    async removeMember(teamId, userId) {
      return members.get(userId)?.teamId === teamId && members.delete(userId);
    },

    async addInvite(invite) {
      invites.set(invite.id, { ...invite });
    },
    async listInvites(teamId, now) {
      return structuredClone(
        [...invites.values()].filter(
          (invite) => invite.teamId === teamId && invite.expiresAt > now,
        ),
      );
    },
    async findInvite(tokenHash, now) {
      return structuredClone(
        [...invites.values()].find(
          (invite) => invite.tokenHash === tokenHash && invite.expiresAt > now,
        ),
      );
    },
    async takeInvite(tokenHash, now) {
      const invite = await this.findInvite(tokenHash, now);
      return invite && invites.delete(invite.id) ? invite : undefined;
    },
    async deleteInvite(teamId, id) {
      return invites.get(id)?.teamId === teamId && invites.delete(id);
    },

    async addInspection(inspection) {
      inspections.set(inspection.id, structuredClone(inspection));
    },
    async findInspection(scope, id) {
      return structuredClone(inside(scope, id));
    },
    async listInspections(scope, filter, limit, after) {
      const isAfter = ({ createdAt, id }: Inspection) =>
        !after ||
        createdAt < after.createdAt ||
        (createdAt.getTime() === after.createdAt.getTime() && id < after.id);
      return [...inspections.values()]
        .filter((item) => isIn(scope)(item) && matches(item, filter) && isAfter(item))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : -1))
        .slice(0, limit)
        .map((item) => structuredClone(rowOf(item)));
    },
    async countInspections(teamId) {
      return [...inspections.values()].filter(isIn({ teamId })).length;
    },
    async changeInspection(scope, id, entry, status) {
      const found = inside(scope, id);
      if (!found) return false;
      found.history.push({ ...entry });
      if (status) found.status = status;
      return true;
    },
    async deleteInspection(scope, id) {
      if (!inside(scope, id)) return false;
      inspections.delete(id);
      remove(photos, ({ inspectionId }) => inspectionId === id);
      return true;
    },

    async addPhoto(scope, photo, entry, most) {
      const found = inside(scope, photo.inspectionId);
      if (!found || found.photos.length >= most) return false;
      photos.set(photo.id, structuredClone(photo));
      found.photos.push({ id: photo.id, bytes: photo.bytes });
      found.history.push({ ...entry });
      return true;
    },
    async findPhoto(teamId, id) {
      const photo = photos.get(id);
      return photo?.teamId === teamId ? structuredClone(photo) : undefined;
    },
    async countPhotos(teamId) {
      return [...photos.values()].filter((photo) => !teamId || photo.teamId === teamId).length;
    },

    async forget(userId) {
      for (const item of inspections.values()) {
        if (item.inspectorId === userId) {
          item.inspectorId = null;
          item.inspectorName = FORMER;
        }
        for (const entry of item.history) {
          if (entry.byId === userId) [entry.byId, entry.by] = [null, FORMER];
        }
      }
    },
  };
}
