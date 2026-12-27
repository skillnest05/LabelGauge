import { Binary, type Db, type Filter } from 'mongodb';
import type { InspectionFilter } from '../inspections/filter';
import type { Inspection } from '../inspections/types';
import { plain } from './mongo-store';
import {
  FORMER,
  rowOf,
  type Invite,
  type Member,
  type Photo,
  type Scope,
  type Team,
  type TeamStore,
} from './team-store';

type Stored<T extends { id: string }> = Omit<T, 'id'> & { _id: string };
const toStored = <T extends { id: string }>({ id, ...rest }: T) =>
  ({ _id: id, ...rest }) as unknown as Stored<T>;
const fromStored = <T extends { id: string }>({ _id, ...rest }: Stored<T>) =>
  ({ id: _id, ...rest }) as unknown as T;
const maybe = <T extends { id: string }>(found: unknown) =>
  found ? fromStored<T>(found as Stored<T>) : undefined;

const DUPLICATE = 11_000;
const isDuplicate = (error: unknown) => (error as { code?: unknown }).code === DUPLICATE;

function conditions(
  scope: Scope,
  { words, barcode, outcome, status, inspectorId, rule, from, before }: InspectionFilter,
): Filter<Stored<Inspection>> {
  // The scope wins, so a filter can never show more than this person may see.
  const by = scope.inspectorId ?? inspectorId;
  return {
    teamId: scope.teamId,
    ...(by && { inspectorId: by }),
    ...(barcode && { barcode }),
    ...(outcome && { outcome }),
    ...(status && { status }),
    ...(rule && { failed: rule }),
    ...((from || before) && {
      createdAt: { ...(from && { $gte: from }), ...(before && { $lt: before }) },
    }),
    ...(words.length > 0 && { $and: words.map((word) => ({ search: { $regex: plain(word) } })) }),
  } as Filter<Stored<Inspection>>;
}

/** Keeps teams and inspections in MongoDB. */
export function mongoTeamStore(db: Db): TeamStore {
  const teams = db.collection<Stored<Team>>('teams');
  const members = db.collection<Stored<Member>>('members');
  const invites = db.collection<Stored<Invite>>('invites');
  const inspections = db.collection<Stored<Inspection>>('inspections');
  const photos = db.collection<Omit<Stored<Photo>, 'data'> & { data: Binary }>('photos');
  const inside = ({ teamId, inspectorId }: Scope, id: string) =>
    ({ _id: id, teamId, ...(inspectorId && { inspectorId }) }) as Filter<Stored<Inspection>>;

  return {
    async addTeam(team, founder) {
      // The membership goes first, because it is what can be refused.
      if (!(await this.addMember(founder))) return false;
      await teams.insertOne(toStored(team) as never);
      return true;
    },
    async findTeam(id) {
      return maybe<Team>(await teams.findOne({ _id: id }));
    },
    async deleteTeam(id) {
      await photos.deleteMany({ teamId: id });
      await inspections.deleteMany({ teamId: id });
      await invites.deleteMany({ teamId: id });
      await teams.deleteOne({ _id: id });
      await members.deleteMany({ teamId: id });
    },

    async findMember(userId) {
      return maybe<Member>(await members.findOne({ _id: userId }));
    },
    async addMember(member) {
      try {
        await members.insertOne(toStored(member) as never);
        return true;
      } catch (error) {
        if (isDuplicate(error)) return false;
        throw error;
      }
    },
    async listMembers(teamId) {
      const found = await members.find({ teamId }).sort({ joinedAt: 1 }).toArray();
      return found.map((member) => fromStored<Member>(member as Stored<Member>));
    },
    async setRole(teamId, userId, role) {
      const { matchedCount } = await members.updateOne({ _id: userId, teamId }, { $set: { role } });
      return matchedCount > 0;
    },
    async removeMember(teamId, userId) {
      return (await members.deleteOne({ _id: userId, teamId })).deletedCount > 0;
    },

    async addInvite(invite) {
      await invites.insertOne(toStored(invite) as never);
    },
    async listInvites(teamId, now) {
      const found = await invites.find({ teamId, expiresAt: { $gt: now } }).toArray();
      return found.map((invite) => fromStored<Invite>(invite as Stored<Invite>));
    },
    async findInvite(tokenHash, now) {
      return maybe<Invite>(await invites.findOne({ tokenHash, expiresAt: { $gt: now } }));
    },
    async takeInvite(tokenHash, now) {
      return maybe<Invite>(await invites.findOneAndDelete({ tokenHash, expiresAt: { $gt: now } }));
    },
    async deleteInvite(teamId, id) {
      return (await invites.deleteOne({ _id: id, teamId })).deletedCount > 0;
    },

    async addInspection(inspection) {
      await inspections.insertOne(toStored(inspection) as never);
    },
    async findInspection(scope, id) {
      return maybe<Inspection>(await inspections.findOne(inside(scope, id)));
    },
    async listInspections(scope, filter, limit, after) {
      const position = after && {
        $or: [
          { createdAt: { $lt: after.createdAt } },
          { createdAt: after.createdAt, _id: { $lt: after.id } },
        ],
      };
      const found = await inspections
        .find({ $and: [conditions(scope, filter), position ?? {}] } as never, {
          projection: { facts: 0, result: 0, history: 0, search: 0, photos: 0 },
        })
        .sort({ createdAt: -1, _id: -1 })
        .limit(limit)
        .toArray();
      return found.map((item) => rowOf(fromStored<Inspection>(item as Stored<Inspection>)));
    },
    async countInspections(teamId) {
      return inspections.countDocuments({ teamId });
    },
    async changeInspection(scope, id, entry, status) {
      const { matchedCount } = await inspections.updateOne(inside(scope, id), {
        $push: { history: entry },
        ...(status && { $set: { status } }),
      } as never);
      return matchedCount > 0;
    },
    async deleteInspection(scope, id) {
      if ((await inspections.deleteOne(inside(scope, id))).deletedCount === 0) return false;
      await photos.deleteMany({ inspectionId: id });
      return true;
    },

    async addPhoto(scope, photo, entry, most) {
      const { data, ...rest } = photo;
      await photos.insertOne({ ...toStored(rest), data: new Binary(data) } as never);
      // Only added while there is room, also when several photos arrive together.
      const { matchedCount } = await inspections.updateOne(
        { ...inside(scope, photo.inspectionId), [`photos.${most - 1}`]: { $exists: false } },
        { $push: { photos: { id: photo.id, bytes: photo.bytes }, history: entry } } as never,
      );
      if (matchedCount === 0) await photos.deleteOne({ _id: photo.id });
      return matchedCount > 0;
    },
    async findPhoto(teamId, id) {
      const found = await photos.findOne({ _id: id, teamId });
      if (!found) return undefined;
      const { data, ...rest } = found;
      return { ...fromStored(rest as never), data: new Uint8Array(data.value()) } as Photo;
    },
    async countPhotos(teamId) {
      return teamId ? photos.countDocuments({ teamId }) : photos.estimatedDocumentCount();
    },

    async forget(userId) {
      await inspections.updateMany(
        { inspectorId: userId },
        { $set: { inspectorId: null, inspectorName: FORMER } },
      );
      await inspections.updateMany(
        { 'history.byId': userId },
        { $set: { 'history.$[own].byId': null, 'history.$[own].by': FORMER } } as never,
        { arrayFilters: [{ 'own.byId': userId }] },
      );
    },
  };
}

/** Safe to run on every start. */
export async function prepareTeams(db: Db): Promise<void> {
  await Promise.all([
    db.collection('members').createIndex({ teamId: 1 }),
    db.collection('invites').createIndex({ tokenHash: 1 }, { unique: true }),
    db.collection('invites').createIndex({ teamId: 1 }),
    db.collection('invites').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection('inspections').createIndex({ teamId: 1, createdAt: -1, _id: -1 }),
    // Many inspections have no barcode, and those stay out of this one.
    db
      .collection('inspections')
      .createIndex(
        { teamId: 1, barcode: 1, createdAt: -1 },
        { partialFilterExpression: { barcode: { $exists: true } } },
      ),
    db.collection('inspections').createIndex({ inspectorId: 1 }),
    db.collection('inspections').createIndex({ 'history.byId': 1 }),
    db.collection('photos').createIndex({ teamId: 1 }),
    db.collection('photos').createIndex({ inspectionId: 1 }),
  ]);
}
