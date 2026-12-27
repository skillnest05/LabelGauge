import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Server } from './server';
import type { TeamView } from './team-api';

/** Without this cookie nobody is signed in, so there is no need to wait for the database. */
const SESSION_COOKIE = /(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=/;

/** Whether this copy of the site can send emails. */
export const sendsEmail = () => Boolean(process.env.BREVO_API_KEY && process.env.MAIL_FROM);

export interface Visitor {
  api: Server['api'];
  teamApi: Server['teamApi'];
  accountApi: Server['accountApi'];
  userId: string;
}

/** Who is signed in, if anyone. */
export async function currentUser(): Promise<Visitor | undefined> {
  // Read first, so Next.js never builds this page ahead of time without a database.
  const sent = await headers();
  if (!SESSION_COOKIE.test(sent.get('cookie') ?? '')) return undefined;
  const { getServer } = await import('./server');
  const server = await getServer();
  const userId = await server?.api.userIdOf(sent);
  if (!server || !userId) return undefined;
  return { api: server.api, teamApi: server.teamApi, accountApi: server.accountApi, userId };
}

/** For pages that belong to an account. Sends everyone else to sign in, and then back. */
export async function requireUser(page = '/saved'): Promise<Visitor> {
  return (
    (await currentUser()) ??
    redirect(page === '/saved' ? '/sign-in' : `/sign-in?next=${encodeURIComponent(page)}`)
  );
}

/** For the pages of a team. People without a team are sent to where they can start one. */
export async function requireTeam(page: string): Promise<Visitor & { team: TeamView }> {
  const visitor = await requireUser(page);
  const team = await visitor.teamApi.teamFor(visitor.userId);
  return team ? { ...visitor, team } : redirect('/team');
}
