import { randomBytes } from 'node:crypto';
import { MongoClient } from 'mongodb';
import { createApi, type Api } from './api';
import { createAuth, memoryAuthDatabase, mongoAuthDatabase, type Auth } from './auth';
import { unavailable } from './http';
import { mongoStore, prepareDatabase } from './mongo-store';
import { mongoTeamStore, prepareTeams } from './mongo-team-store';
import { memoryStore, type Store } from './store';
import { createTeamApi, type TeamApi } from './team-api';
import { memoryTeamStore, type TeamStore } from './team-store';

export interface Server {
  auth: Auth;
  api: Api;
  teamApi: TeamApi;
}

// Next.js loads this file more than once in one process. All copies share one connection.
const shared = globalThis as { labelGaugeServer?: Promise<Server> };

/** Connects on first use. `undefined` when this copy of the site has no database set up. */
export async function getServer(): Promise<Server | undefined> {
  const { MONGODB_URI, LABELGAUGE_MEMORY_STORE } = process.env;
  if (!MONGODB_URI && LABELGAUGE_MEMORY_STORE !== 'yes') return undefined;
  shared.labelGaugeServer ??= MONGODB_URI ? connect(MONGODB_URI) : startInMemory();
  try {
    return await shared.labelGaugeServer;
  } catch (error) {
    // The next request tries again.
    delete shared.labelGaugeServer;
    throw error;
  }
}

async function connect(uri: string): Promise<Server> {
  const { BETTER_AUTH_SECRET: secret, BETTER_AUTH_URL: siteUrl, MONGODB_DB } = process.env;
  if (!secret || secret.length < 32) throw new Error('BETTER_AUTH_SECRET needs 32 letters or more');
  if (!siteUrl) throw new Error('BETTER_AUTH_URL is not set');
  const client = new MongoClient(uri, { maxPoolSize: 10, serverSelectionTimeoutMS: 5000 });
  try {
    await client.connect();
    const db = client.db(MONGODB_DB ?? 'labelgauge');
    await Promise.all([prepareDatabase(db), prepareTeams(db)]);
    return assemble(mongoStore(db), mongoTeamStore(db), {
      database: mongoAuthDatabase(db, client),
      secret,
      siteUrl,
      limitRequests: true,
    });
  } catch (error) {
    await client.close();
    throw error;
  }
}

/** For trying the app and testing it. Everything is lost when the process stops. */
async function startInMemory(): Promise<Server> {
  return assemble(memoryStore(), memoryTeamStore(), {
    database: memoryAuthDatabase(),
    secret: randomBytes(32).toString('hex'),
    siteUrl: process.env.BETTER_AUTH_URL ?? 'http://localhost:3000',
    limitRequests: false,
  });
}

function assemble(
  store: Store,
  teams: TeamStore,
  options: Omit<Parameters<typeof createAuth>[0], 'onDeleteUser'>,
): Server {
  const auth = createAuth({
    ...options,
    async onDeleteUser(userId) {
      await teamApi.forgetUser(userId);
      await store.deleteUser(userId);
    },
  });
  const teamApi = createTeamApi({ auth, store, teams });
  return { auth, api: createApi({ auth, store }), teamApi };
}

/** Runs a request once the server is ready, or answers that saving is not available. */
export async function withServer(handle: (server: Server) => Promise<Response>): Promise<Response> {
  try {
    const server = await getServer();
    return server ? await handle(server) : unavailable();
  } catch (error) {
    console.error('LabelGauge server', error);
    return unavailable();
  }
}
