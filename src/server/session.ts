import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getServer, type Server } from './server';

/** For pages that belong to an account. Sends everyone else to the sign-in page. */
export async function requireUser(): Promise<{ api: Server['api']; userId: string }> {
  // Read first, so Next.js never builds this page ahead of time without a database.
  const sent = await headers();
  const server = await getServer();
  const userId = await server?.api.userIdOf(sent);
  if (!server || !userId) redirect('/sign-in');
  return { api: server.api, userId };
}
