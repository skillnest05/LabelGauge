import { APIError } from 'better-auth/api';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { mongodbAdapter } from 'better-auth/adapters/mongodb';
import { betterAuth, type BetterAuthOptions } from 'better-auth/minimal';
import type { Db, MongoClient } from 'mongodb';
import { PASSWORD_LENGTH } from '../account/types';
import { ApiError } from './http';
import { checkMail, resetMail, type Mail, type SendMail } from './mail';

type Adapter = NonNullable<BetterAuthOptions['database']>;
export interface AuthDatabase {
  adapter: Adapter;
}

export function memoryAuthDatabase(): AuthDatabase & { tables: Record<string, unknown[]> } {
  const tables = { user: [], session: [], account: [], verification: [], rateLimit: [] };
  return { tables, adapter: memoryAdapter(tables) };
}

export function mongoAuthDatabase(db: Db, client: MongoClient, transaction = true): AuthDatabase {
  return { adapter: mongodbAdapter(db, { client, transaction }) };
}

export function createAuth(options: {
  database: AuthDatabase;
  secret: string;
  siteUrl: string;
  limitRequests: boolean;
  onDeleteUser: (userId: string) => Promise<void>;
  /** Without it, no emails are sent, and people get back in with their recovery code. */
  sendMail?: SendMail | undefined;
  /** Finishes work after the answer was sent, so the time says nothing about an account. */
  inBackground?: (work: Promise<unknown>) => void;
}) {
  const { database, secret, siteUrl, limitRequests, onDeleteUser, sendMail, inBackground } =
    options;
  const send = async (mail: Mail) => {
    try {
      await sendMail?.(mail);
    } catch (error) {
      console.error('LabelGauge mail', error);
    }
  };
  return betterAuth({
    appName: 'LabelGauge',
    baseURL: siteUrl,
    secret,
    database: database.adapter,
    telemetry: { enabled: false },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: PASSWORD_LENGTH.least,
      maxPasswordLength: PASSWORD_LENGTH.most,
      revokeSessionsOnPasswordReset: true,
      ...(sendMail && {
        sendResetPassword: ({ user, url }: { user: { email: string }; url: string }) =>
          send(resetMail(user.email, url)),
      }),
    },
    ...(sendMail && {
      emailVerification: {
        sendOnSignUp: true,
        sendVerificationEmail: ({ user, url }: { user: { email: string }; url: string }) =>
          send(checkMail(user.email, url)),
      },
    }),
    ...(inBackground && { advanced: { backgroundTasks: { handler: inBackground } } }),
    user: {
      deleteUser: {
        enabled: true,
        // Labels first. If this fails, the account is still there to try again.
        beforeDelete: async (user) => {
          try {
            await onDeleteUser(user.id);
          } catch (error) {
            // Only our own answers are shown, such as that a team would be left without a supervisor.
            if (!(error instanceof ApiError)) throw error;
            throw new APIError('CONFLICT', { message: error.message });
          }
        },
      },
    },
    // Kept in the database, because each server has its own memory.
    rateLimit: { enabled: limitRequests, storage: 'database', window: 60, max: 100 },
  });
}

export type Auth = ReturnType<typeof createAuth>;
