import { randomInt } from 'node:crypto';
import { APIError } from 'better-auth/api';
import { z } from 'zod';
import { PASSWORD_LENGTH, type AccountView } from '../account/types';
import type { Auth } from './auth';
import {
  ApiError,
  done,
  errorResponse,
  guardWith,
  hash,
  isSameSite,
  json,
  limiterWith,
  readJson,
  userFinder,
  visitorOf,
} from './http';
import type { Store } from './store';

/** Without letters and digits that look alike, because people write a code down by hand. */
const LETTERS = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
const CODE_LENGTH = 20;
const HOURLY = 20;

/** Close to 100 random bits, so nobody can guess one. */
const newCode = () =>
  Array.from({ length: CODE_LENGTH }, (_, i) => {
    const letter = LETTERS[randomInt(LETTERS.length)] ?? '';
    return i > 0 && i % 5 === 0 ? `-${letter}` : letter;
  }).join('');
const plainCode = (code: string) => code.toUpperCase().replace(/[^A-Z\d]/g, '');

const passwordSchema = z.object({ password: z.string().min(1).max(PASSWORD_LENGTH.most) });
const resetSchema = z.object({
  email: z.string().trim().toLowerCase().max(320),
  code: z.string().max(60).transform(plainCode),
  password: z.string().min(PASSWORD_LENGTH.least).max(PASSWORD_LENGTH.most),
});

export type AccountApi = ReturnType<typeof createAccountApi>;

/** Getting back into an account without email: a code that the user keeps, and that works once. */
export function createAccountApi({
  auth,
  store,
  secret,
  now = () => new Date(),
}: {
  auth: Auth;
  store: Store;
  secret: string;
  now?: () => Date;
}) {
  const forUser = guardWith(userFinder(auth));
  const limit = limiterWith((key, until) => store.count(key, until), now);

  return {
    async accountFor(userId: string): Promise<AccountView | undefined> {
      const { internalAdapter } = await auth.$context;
      const [user, codeMadeOn] = await Promise.all([
        internalAdapter.findUserById(userId),
        store.findRecovery(userId),
      ]);
      if (!user) return undefined;
      return {
        email: user.email,
        isEmailChecked: user.emailVerified,
        ...(codeMadeOn && { codeMadeOn }),
      };
    },

    /** Asks for the password, so that a borrowed phone is not enough to take over an account. */
    createCode: forUser(async (userId, request) => {
      const { password } = await readJson(request, passwordSchema, 5000);
      await limit('recovery', userId, HOURLY);
      try {
        await auth.api.verifyPassword({ body: { password }, headers: request.headers });
      } catch (error) {
        if (error instanceof APIError) throw new ApiError('wrong-password');
        throw error;
      }
      const code = newCode();
      await store.setRecovery(userId, hash(plainCode(code)), now());
      return json({ code }, 201);
    }),

    async resetPassword(request: Request): Promise<Response> {
      try {
        if (!isSameSite(request)) throw new ApiError('other-site');
        const { email, code, password } = await readJson(request, resetSchema, 5000);
        await limit('reset', visitorOf(request, secret), HOURLY);
        const { internalAdapter, password: passwords } = await auth.$context;
        const found = await internalAdapter.findUserByEmail(email);
        // Done for every request, so the time it takes does not say whether there is an account.
        const hashed = await passwords.hash(password);
        const isRight = await store.takeRecovery(found?.user.id ?? 'nobody', hash(code));
        if (!found || !isRight) throw new ApiError('wrong-code');
        await internalAdapter.updatePassword(found.user.id, hashed);
        // Whoever was signed in, perhaps with the old password, has to sign in again.
        await internalAdapter.deleteUserSessions(found.user.id);
        return done();
      } catch (error) {
        return errorResponse(error);
      }
    },
  };
}
