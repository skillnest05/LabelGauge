import { createHash, randomBytes } from 'node:crypto';
import { checkLabel, type CheckResult } from '../core/rules';
import type { Auth } from './auth';
import { draftSchema } from './facts-schema';
import type { CheckSummary, Position, SavedCheck, Store } from './store';

const HOUR = 3_600_000;
const LINK_LIFETIME = 30 * 24 * HOUR;
const PAGE_SIZE = 20;
const MAX_BODY_BYTES = 100_000;
/** For each account and hour. Far above what checking labels by hand needs. */
const HOURLY = { save: 60, share: 60 };

const ERRORS = {
  invalid: [400, 'Some of this could not be read. Check the details and try again.'],
  'signed-out': [401, 'Sign in first.'],
  'other-site': [403, 'This request came from another website.'],
  'not-found': [404, 'This does not exist, or it is not yours.'],
  'too-large': [413, 'This label has too much text to save.'],
  'too-many': [429, 'That is a lot in one hour. Try again later.'],
  unavailable: [503, 'Saved checks are not available right now. Try again in a minute.'],
} as const;
type ErrorCode = keyof typeof ERRORS;

class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly fields?: string[],
  ) {
    super(code);
  }
}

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
  const userIdOf = async (headers: Headers) => (await auth.api.getSession({ headers }))?.user.id;

  /** Runs one request for its signed-in user, and turns failures into plain answers. */
  const forUser =
    <Args extends unknown[]>(
      handle: (userId: string, request: Request, ...args: Args) => Promise<Response>,
    ) =>
    async (request: Request, ...args: Args): Promise<Response> => {
      try {
        if (request.method !== 'GET' && !isSameSite(request)) throw new ApiError('other-site');
        const userId = await userIdOf(request.headers);
        if (!userId) throw new ApiError('signed-out');
        return await handle(userId, request, ...args);
      } catch (error) {
        return errorResponse(error);
      }
    };

  const limit = async (action: keyof typeof HOURLY, userId: string) => {
    const hourEnds = new Date((Math.floor(now().getTime() / HOUR) + 1) * HOUR);
    const total = await store.count(`${action} ${userId}`, hourEnds);
    if (total > HOURLY[action]) throw new ApiError('too-many');
  };

  const listFor = async (userId: string, cursor?: string) => {
    const after = cursor === undefined ? undefined : positionFrom(cursor);
    // One more than a page shows whether there is another page.
    const found = await store.listChecks(userId, PAGE_SIZE + 1, after);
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
      const { name, packedOn, facts } = await readDraft(request);
      await limit('save', userId);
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
      return new Response(null, { status: 204 });
    }),

    shareCheck: forUser(async (userId, _request, id: string) => {
      if (!(await store.findCheck(userId, id))) throw new ApiError('not-found');
      await limit('share', userId);
      const token = randomBytes(16).toString('base64url');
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
      return new Response(null, { status: 204 });
    }),

    async sharedCheck(token: string): Promise<SharedCheck | undefined> {
      if (!/^[\w-]{22}$/.test(token)) return undefined;
      const check = await store.findShared(hash(token), now());
      return check && { name: check.name, createdAt: check.createdAt, result: check.result };
    },
  };
}

const newId = () => randomBytes(12).toString('hex');
const hash = (token: string) => createHash('sha256').update(token).digest('hex');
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

/** Browsers say where a request comes from, and a website cannot change that. */
function isSameSite({ headers }: Request): boolean {
  const from = headers.get('sec-fetch-site');
  if (from) return from === 'same-origin';
  const origin = headers.get('origin');
  // Outside a browser there is no other website that could misuse the cookie.
  if (!origin) return true;
  const host = headers.get('x-forwarded-host') ?? headers.get('host');
  return URL.canParse(origin) && new URL(origin).host === host;
}

async function readDraft(request: Request) {
  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > MAX_BODY_BYTES) throw new ApiError('too-large');
  const body = await request.text();
  if (Buffer.byteLength(body) > MAX_BODY_BYTES) throw new ApiError('too-large');

  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    throw new ApiError('invalid');
  }
  const parsed = draftSchema.safeParse(value);
  if (!parsed.success) {
    throw new ApiError(
      'invalid',
      parsed.error.issues.slice(0, 5).map(({ path }) => path.join('.')),
    );
  }
  return parsed.data;
}

/** The rules throw a RangeError for numbers that make no sense, such as a panel with no size. */
function resultOf(check: () => CheckResult): CheckResult {
  try {
    return check();
  } catch (error) {
    if (error instanceof RangeError) throw new ApiError('invalid');
    throw error;
  }
}

const cursorFor = ({ createdAt, id }: Position) => `${createdAt.getTime()}-${id}`;
function positionFrom(cursor: string): Position {
  const [, time, id] = /^(\d{1,15})-([0-9a-f]{24})$/.exec(cursor) ?? [];
  if (!time || !id) throw new ApiError('invalid');
  return { createdAt: new Date(Number(time)), id };
}

function json(value: unknown, status = 200): Response {
  return Response.json(value, { status, headers: { 'cache-control': 'private, no-store' } });
}

export function errorResponse(error: unknown): Response {
  if (!(error instanceof ApiError)) console.error('LabelGauge API', error);
  const { code, fields } = error instanceof ApiError ? error : new ApiError('unavailable');
  const [status, message] = ERRORS[code];
  return json({ error: { code, message, ...(fields && { fields }) } }, status);
}

export const unavailable = () => errorResponse(new ApiError('unavailable'));
