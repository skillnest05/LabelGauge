import type { CheckResult, LabelFacts } from '../core/rules';

export interface SavedCheck {
  id: string;
  userId: string;
  name: string;
  createdAt: Date;
  facts: LabelFacts;
  result: CheckResult;
}

export type CheckSummary = Omit<SavedCheck, 'facts' | 'userId'>;

export interface ShareLink {
  id: string;
  checkId: string;
  userId: string;
  /** The link's secret is shown once and never stored. */
  tokenHash: string;
  createdAt: Date;
  expiresAt: Date;
}

export interface Position {
  createdAt: Date;
  id: string;
}

/** Everything kept for users. Each call that reads or changes something names its owner. */
export interface Store {
  addCheck(check: SavedCheck): Promise<void>;
  /** Newest first, starting after `after`. Every word must be in the name. */
  listChecks(
    userId: string,
    limit: number,
    after?: Position,
    words?: readonly string[],
  ): Promise<CheckSummary[]>;
  findCheck(userId: string, id: string): Promise<SavedCheck | undefined>;
  /** Deletes a check with its links. False when this user has no such check. */
  deleteCheck(userId: string, id: string): Promise<boolean>;
  addLink(link: ShareLink): Promise<void>;
  listLinks(userId: string, checkId: string, now: Date): Promise<ShareLink[]>;
  deleteLink(userId: string, id: string): Promise<boolean>;
  findShared(tokenHash: string, now: Date): Promise<SavedCheck | undefined>;
  /** Keeps the hash of a recovery code. An older code of this user stops working. */
  setRecovery(userId: string, codeHash: string, createdAt: Date): Promise<void>;
  /** When the code that works now was made. */
  findRecovery(userId: string): Promise<Date | undefined>;
  /** Uses up a code. False when it is not the one that works now. */
  takeRecovery(userId: string, codeHash: string): Promise<boolean>;
  deleteUser(userId: string): Promise<void>;
  /** Counts one more use of `key` and returns the total. The count is dropped after `until`. */
  count(key: string, until: Date): Promise<number>;
}

const summaryOf = ({ id, name, createdAt, result }: SavedCheck): CheckSummary => ({
  id,
  name,
  createdAt,
  result,
});

/** Keeps everything in this process, for tests and for trying the app without a database. */
export function memoryStore(): Store {
  const checks = new Map<string, SavedCheck>();
  const links = new Map<string, ShareLink>();
  const counts = new Map<string, number>();
  const recovery = new Map<string, { codeHash: string; createdAt: Date }>();
  const ownCheck = (userId: string, id: string) => {
    const check = checks.get(id);
    return check?.userId === userId ? check : undefined;
  };
  const deleteLinks = (matches: (link: ShareLink) => boolean) => {
    for (const link of links.values()) if (matches(link)) links.delete(link.id);
  };

  return {
    async addCheck(check) {
      checks.set(check.id, structuredClone(check));
    },
    async listChecks(userId, limit, after, words = []) {
      const isAfter = ({ createdAt, id }: SavedCheck) =>
        !after ||
        createdAt < after.createdAt ||
        (createdAt.getTime() === after.createdAt.getTime() && id < after.id);
      return [...checks.values()]
        .filter(
          (check) =>
            check.userId === userId &&
            isAfter(check) &&
            words.every((word) => check.name.toLowerCase().includes(word)),
        )
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : -1))
        .slice(0, limit)
        .map(summaryOf);
    },
    async findCheck(userId, id) {
      return structuredClone(ownCheck(userId, id));
    },
    async deleteCheck(userId, id) {
      if (!ownCheck(userId, id)) return false;
      checks.delete(id);
      deleteLinks((link) => link.checkId === id);
      return true;
    },
    async addLink(link) {
      links.set(link.id, { ...link });
    },
    async listLinks(userId, checkId, now) {
      return [...links.values()].filter(
        (link) => link.userId === userId && link.checkId === checkId && link.expiresAt > now,
      );
    },
    async deleteLink(userId, id) {
      return links.get(id)?.userId === userId && links.delete(id);
    },
    async findShared(tokenHash, now) {
      const link = [...links.values()].find((item) => item.tokenHash === tokenHash);
      if (!link || link.expiresAt <= now) return undefined;
      return structuredClone(checks.get(link.checkId));
    },
    async setRecovery(userId, codeHash, createdAt) {
      recovery.set(userId, { codeHash, createdAt });
    },
    async findRecovery(userId) {
      return recovery.get(userId)?.createdAt;
    },
    async takeRecovery(userId, codeHash) {
      return recovery.get(userId)?.codeHash === codeHash && recovery.delete(userId);
    },
    async deleteUser(userId) {
      recovery.delete(userId);
      for (const check of checks.values()) if (check.userId === userId) checks.delete(check.id);
      deleteLinks((link) => link.userId === userId);
    },
    async count(key, until) {
      const window = `${key} ${until.getTime()}`;
      const total = (counts.get(window) ?? 0) + 1;
      counts.set(window, total);
      return total;
    },
  };
}
