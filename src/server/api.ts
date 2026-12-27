import { checkLabel, type CheckResult } from '../core/rules';
import { wordsIn } from '../inspections/filter';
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
  readJson,
  resultOf,
  userFinder,
} from './http';
import type { CheckSummary, SavedCheck, Store } from './store';

const LINK_LIFETIME = 30 * 24 * HOUR;
const PAGE_SIZE = 20;
/** For each account and hour. Far above what checking labels by hand needs. */
const HOURLY = { save: 60, share: 60 };

/** What anyone with a link can see. It leaves out who saved it and the contact details. */
export interface SharedCheck {
  name: string;
  createdAt: Date;
  result: CheckResult;
}

export type Api = ReturnType<typeof createApi>;

export function createApi({
  auth,
  store,
  now = () => new Date(),
}: {
  auth: Auth;
  store: Store;
  now?: () => Date;
}) {
  const userIdOf = userFinder(auth);
  const forUser = guardWith(userIdOf);
  const limit = limiterWith((key, until) => store.count(key, until), now);

  const listFor = async (userId: string, cursor?: string, search = '') => {
    const after = cursor === undefined ? undefined : positionFrom(cursor);
    // One more than a page shows whether there is another page.
    const found = await store.listChecks(userId, PAGE_SIZE + 1, after, wordsIn(search));
    const checks = found.slice(0, PAGE_SIZE);
    const last = checks.at(-1);
    return { checks, ...(found.length > PAGE_SIZE && last && { next: cursorFor(last) }) };
  };

  const checkFor = async (userId: string, id: string) => {
    const check = await store.findCheck(userId, id);
    if (!check) return undefined;
    const links = await store.listLinks(userId, id, now());
    return {
      ...withoutOwner(check),
      links: links.map((link) => ({
        id: link.id,
        createdAt: link.createdAt,
        expiresAt: link.expiresAt,
      })),
    };
  };

  return {
    // Used by pages, which do their own redirects.
    userIdOf,
    listFor,
    checkFor,

    saveCheck: forUser(async (userId, request) => {
      const { name, packedOn, facts } = await readJson(request, draftSchema);
      await limit('save', userId, HOURLY.save);
      const check: SavedCheck = {
        id: newId(),
        userId,
        name,
        createdAt: now(),
        facts,
        result: resultOf(() => checkLabel(facts, packedOn)),
      };
      await store.addCheck(check);
      return json({ id: check.id }, 201);
    }),

    listChecks: forUser(async (userId, request) => {
      const cursor = new URL(request.url).searchParams.get('cursor') ?? undefined;
      const { checks, next } = await listFor(userId, cursor);
      return json({ checks: checks.map(summaryJson), ...(next && { next }) });
    }),

    readCheck: forUser(async (userId, _request, id: string) => {
      const check = await checkFor(userId, id);
      if (!check) throw new ApiError('not-found');
      return json(check);
    }),

    deleteCheck: forUser(async (userId, _request, id: string) => {
      if (!(await store.deleteCheck(userId, id))) throw new ApiError('not-found');
      return done();
    }),

    shareCheck: forUser(async (userId, _request, id: string) => {
      if (!(await store.findCheck(userId, id))) throw new ApiError('not-found');
      await limit('share', userId, HOURLY.share);
      const token = newToken();
      const createdAt = now();
      const expiresAt = new Date(createdAt.getTime() + LINK_LIFETIME);
      const link = {
        id: newId(),
        checkId: id,
        userId,
        tokenHash: hash(token),
        createdAt,
        expiresAt,
      };
      await store.addLink(link);
      return json({ id: link.id, token, createdAt, expiresAt }, 201);
    }),

    deleteLink: forUser(async (userId, _request, id: string) => {
      if (!(await store.deleteLink(userId, id))) throw new ApiError('not-found');
      return done();
    }),

    async sharedCheck(token: string): Promise<SharedCheck | undefined> {
      if (!isToken(token)) return undefined;
      const check = await store.findShared(hash(token), now());
      return check && { name: check.name, createdAt: check.createdAt, result: check.result };
    },
  };
}

const withoutOwner = ({ id, name, createdAt, facts, result }: SavedCheck) => ({
  id,
  name,
  createdAt,
  facts,
  result,
});

function summaryJson({ id, name, createdAt, result }: CheckSummary) {
  const { packedOn, status } = result;
  const verdict = result.status === 'checked' ? result.verdict : undefined;
  return { id, name, createdAt, packedOn, status, ...(verdict && { verdict }) };
}
