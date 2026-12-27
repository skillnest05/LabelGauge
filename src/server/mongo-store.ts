import type { Collection, Db } from 'mongodb';
import type { SavedCheck, ShareLink, Store } from './store';

type Stored<T extends { id: string }> = Omit<T, 'id'> & { _id: string };
const toStored = <T extends { id: string }>({ id, ...rest }: T) =>
  ({ _id: id, ...rest }) as unknown as Stored<T>;
const fromStored = <T extends { id: string }>({ _id, ...rest }: Stored<T>) =>
  ({ id: _id, ...rest }) as unknown as T;

/** Text to search for as it is, with no special meaning. */
export const plain = (word: string) => word.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');
const named = (word: string) => ({ name: { $regex: plain(word), $options: 'i' } });

/** Keeps everything in MongoDB. */
export function mongoStore(db: Db): Store {
  const checks = db.collection('checks') as unknown as Collection<Stored<SavedCheck>>;
  const links = db.collection('shareLinks') as unknown as Collection<Stored<ShareLink>>;
  const recovery = db.collection<{ _id: string; codeHash: string; createdAt: Date }>('recovery');
  const counts = db.collection<{ _id: string; total: number; expiresAt: Date }>('counts');

  return {
    async addCheck(check) {
      await checks.insertOne(toStored(check) as never);
    },
    async listChecks(userId, limit, after, words = []) {
      const position = after && {
        $or: [
          { createdAt: { $lt: after.createdAt } },
          { createdAt: after.createdAt, _id: { $lt: after.id } },
        ],
      };
      const found = await checks
        .find({ $and: [{ userId }, position ?? {}, ...words.map(named)] } as never, {
          projection: { facts: 0, userId: 0 },
        })
        .sort({ createdAt: -1, _id: -1 })
        .limit(limit)
        .toArray();
      return found.map((check) => fromStored<SavedCheck>(check as Stored<SavedCheck>));
    },
    async findCheck(userId, id) {
      const check = await checks.findOne({ _id: id, userId } as never);
      return check ? fromStored<SavedCheck>(check as Stored<SavedCheck>) : undefined;
    },
    async deleteCheck(userId, id) {
      // The check goes first. A link without its check shows nothing.
      const { deletedCount } = await checks.deleteOne({ _id: id, userId } as never);
      if (deletedCount === 0) return false;
      await links.deleteMany({ checkId: id } as never);
      return true;
    },
    async addLink(link) {
      await links.insertOne(toStored(link) as never);
    },
    async listLinks(userId, checkId, now) {
      const found = await links
        .find({ userId, checkId, expiresAt: { $gt: now } } as never)
        .toArray();
      return found.map((link) => fromStored<ShareLink>(link as Stored<ShareLink>));
    },
    async deleteLink(userId, id) {
      return (await links.deleteOne({ _id: id, userId } as never)).deletedCount > 0;
    },
    async findShared(tokenHash, now) {
      // MongoDB removes expired links about once a minute, so the date is checked here too.
      const link = await links.findOne({ tokenHash, expiresAt: { $gt: now } } as never);
      if (!link) return undefined;
      const { checkId, userId } = link as Stored<ShareLink>;
      return this.findCheck(userId, checkId);
    },
    async setRecovery(userId, codeHash, createdAt) {
      await recovery.replaceOne({ _id: userId }, { codeHash, createdAt }, { upsert: true });
    },
    async findRecovery(userId) {
      return (await recovery.findOne({ _id: userId }))?.createdAt;
    },
    async takeRecovery(userId, codeHash) {
      return (await recovery.deleteOne({ _id: userId, codeHash })).deletedCount > 0;
    },
    async deleteUser(userId) {
      await recovery.deleteOne({ _id: userId });
      await checks.deleteMany({ userId } as never);
      await links.deleteMany({ userId } as never);
    },
    async count(key, until) {
      const counted = await counts.findOneAndUpdate(
        { _id: `${key} ${until.getTime()}` },
        { $inc: { total: 1 }, $setOnInsert: { expiresAt: until } },
        { upsert: true, returnDocument: 'after' },
      );
      return counted?.total ?? 1;
    },
  };
}

/** Makes the indexes, including the ones that sign-in needs. Safe to run on every start. */
export async function prepareDatabase(db: Db): Promise<void> {
  await Promise.all([
    db.collection('checks').createIndex({ userId: 1, createdAt: -1, _id: -1 }),
    db.collection('shareLinks').createIndex({ tokenHash: 1 }, { unique: true }),
    db.collection('shareLinks').createIndex({ checkId: 1 }),
    db.collection('shareLinks').createIndex({ userId: 1 }),
    db.collection('shareLinks').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection('counts').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection('user').createIndex({ email: 1 }, { unique: true }),
    db.collection('session').createIndex({ token: 1 }, { unique: true }),
    db.collection('session').createIndex({ userId: 1 }),
    db.collection('account').createIndex({ userId: 1 }),
    db.collection('rateLimit').createIndex({ key: 1 }),
  ]);
}
