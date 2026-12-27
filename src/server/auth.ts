import { APIError } from 'better-auth/api';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { mongodbAdapter } from 'better-auth/adapters/mongodb';
import { betterAuth, type BetterAuthOptions } from 'better-auth/minimal';
import type { Db, MongoClient } from 'mongodb';
import { ApiError } from './http';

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

export const PASSWORD_LENGTH = { least: 10, most: 128 };

export function createAuth(options: {
  database: AuthDatabase;
  secret: string;
  siteUrl: string;
  limitRequests: boolean;
  onDeleteUser: (userId: string) => Promise<void>;
}) {
  const { database, secret, siteUrl, limitRequests, onDeleteUser } = options;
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
    },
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
