import { createHash, createHmac, randomBytes } from 'node:crypto';
import type { z } from 'zod';
import type { CheckResult } from '../core/rules';
import type { Auth } from './auth';

export const HOUR = 3_600_000;

const ERRORS = {
  invalid: [400, 'Some of this could not be read. Check the details and try again.'],
  'bad-link': [
    400,
    'Copy the full address of the product page, such as https://shop.example/soap.',
  ],
  'page-not-found': [422, 'This page did not open. Check the link and try again.'],
  'page-refused': [
    422,
    'This shop does not let other sites read its pages. Copy the text of the page or add screenshots instead.',
  ],
  'page-empty': [
    422,
    'The page opened, but it shows no label details as text. Add screenshots of the details instead.',
  ],
  'wrong-password': [400, 'This password is not right.'],
  'wrong-code': [400, 'This email address and code do not belong together, or the code was used.'],
  'signed-out': [401, 'Sign in first.'],
  'other-site': [403, 'This request came from another website.'],
  'not-allowed': [403, 'Only a supervisor of the team can do this.'],
  'not-found': [404, 'This does not exist, or it is not yours.'],
  'no-team': [409, 'Create a team or join one first.'],
  'has-team': [409, 'You are already in a team. Leave it first.'],
  'last-supervisor': [409, 'A team needs a supervisor. Make someone else a supervisor first.'],
  'too-large': [413, 'This is too large to save.'],
  'team-full': [409, 'This team has no more room. Delete old inspections or photos first.'],
  'too-many': [429, 'That is a lot in one hour. Try again later.'],
  unavailable: [503, 'Saving is not available right now. Try again in a minute.'],
} as const;
export type ErrorCode = keyof typeof ERRORS;

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly fields?: string[],
  ) {
    super(ERRORS[code][1]);
  }
}

export const newId = () => randomBytes(12).toString('hex');
/** A secret for an address. Only its hash is stored. */
export const newToken = () => randomBytes(16).toString('base64url');
export const isToken = (text: string) => /^[\w-]{22}$/.test(text);
export const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export function json(value: unknown, status = 200): Response {
  return Response.json(value, { status, headers: { 'cache-control': 'private, no-store' } });
}

export const done = () => new Response(null, { status: 204 });

export function errorResponse(error: unknown): Response {
  if (!(error instanceof ApiError)) console.error('LabelGauge API', error);
  const { code, fields } = error instanceof ApiError ? error : new ApiError('unavailable');
  const [status, message] = ERRORS[code];
  return json({ error: { code, message, ...(fields && { fields }) } }, status);
}

export const unavailable = () => errorResponse(new ApiError('unavailable'));

/** Browsers say where a request comes from, and a website cannot change that. */
export function isSameSite({ headers }: Request): boolean {
  const from = headers.get('sec-fetch-site');
  if (from) return from === 'same-origin';
  const origin = headers.get('origin');
  // Outside a browser there is no other website that could misuse the cookie.
  if (!origin) return true;
  const host = headers.get('x-forwarded-host') ?? headers.get('host');
  return URL.canParse(origin) && new URL(origin).host === host;
}

export const userFinder = (auth: Auth) => async (headers: Headers) =>
  (await auth.api.getSession({ headers }))?.user.id;

/** Runs a request for its signed-in user, and turns failures into plain answers. */
export const guardWith =
  (userIdOf: (headers: Headers) => Promise<string | undefined>) =>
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

/** Tells visitors without an account apart. Their network address itself is not kept. */
export function visitorOf({ headers }: Request, secret: string): string {
  const from = headers.get('x-vercel-forwarded-for') ?? headers.get('x-forwarded-for') ?? '';
  return createHmac('sha256', secret).update(from).digest('hex').slice(0, 32);
}

/** Allows each action a number of times for each account and hour. */
export const limiterWith =
  (count: (key: string, until: Date) => Promise<number>, now: () => Date) =>
  async (action: string, userId: string, most: number) => {
    const hourEnds = new Date((Math.floor(now().getTime() / HOUR) + 1) * HOUR);
    if ((await count(`${action} ${userId}`, hourEnds)) > most) throw new ApiError('too-many');
  };

export async function readBytes(request: Request, most: number): Promise<Uint8Array> {
  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > most) throw new ApiError('too-large');
  const body = new Uint8Array(await request.arrayBuffer());
  if (body.length > most) throw new ApiError('too-large');
  return body;
}

export async function readJson<T extends z.ZodType>(
  request: Request,
  schema: T,
  mostBytes = 100_000,
): Promise<z.output<T>> {
  let value: unknown;
  const body = await readBytes(request, mostBytes);
  try {
    value = JSON.parse(new TextDecoder().decode(body));
  } catch {
    throw new ApiError('invalid');
  }
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new ApiError(
      'invalid',
      parsed.error.issues.slice(0, 5).map(({ path }) => path.join('.')),
    );
  }
  return parsed.data;
}

/** The rules throw a RangeError for numbers that make no sense, such as a panel with no size. */
export function resultOf(check: () => CheckResult): CheckResult {
  try {
    return check();
  } catch (error) {
    if (error instanceof RangeError) throw new ApiError('invalid');
    throw error;
  }
}

export interface Position {
  createdAt: Date;
  id: string;
}
export const cursorFor = ({ createdAt, id }: Position) => `${createdAt.getTime()}-${id}`;
export const isCursor = (text: unknown): text is string =>
  typeof text === 'string' && /^\d{1,15}-[0-9a-f]{24}$/.test(text);
export function positionFrom(cursor: string): Position {
  const [time, id] = cursor.split('-');
  if (!isCursor(cursor) || !time || !id) throw new ApiError('invalid');
  return { createdAt: new Date(Number(time)), id };
}
