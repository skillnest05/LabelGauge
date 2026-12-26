import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Server } from './server';

/** Without this cookie nobody is signed in, so there is no need to wait for the database. */
const SESSION_COOKIE = /(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=/;

/** Who is signed in, if anyone. */
export async function currentUser(): Promise<{ api: Server['api']; userId: string } | undefined> {
  // Read first, so Next.js never builds this page ahead of time without a database.
  const sent = await headers();
  if (!SESSION_COOKIE.test(sent.get('cookie') ?? '')) return undefined;
  const { getServer } = await import('./server');
  const server = await getServer();
  const userId = await server?.api.userIdOf(sent);
  return server && userId ? { api: server.api, userId } : undefined;
}

/** For pages that belong to an account. Sends everyone else to the sign-in page. */
export async function requireUser(): Promise<{ api: Server['api']; userId: string }> {
  return (await currentUser()) ?? redirect('/sign-in');
}
