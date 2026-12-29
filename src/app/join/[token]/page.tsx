import type { Metadata } from 'next';
import { Link } from '../../../components/link';
import { JoinForm } from '../../../components/inspections/join-form';
import { ROLE_NOTES, ROLE_WORDS } from '../../../components/inspections/words';
import { requireUser } from '../../../server/session';

export const metadata: Metadata = {
  title: 'Join a team',
  robots: { index: false, follow: false },
};

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { teamApi, userId } = await requireUser(`/join/${token}`);
  const [invite, own] = await Promise.all([teamApi.inviteFor(token), teamApi.teamFor(userId)]);
  return (
    <div className="wrap narrow stack page">
      {!invite ? (
        <>
          <h1>This invite does not work</h1>
          <p>It was used already, cancelled, or is older than 7 days. Ask for a new link.</p>
        </>
      ) : own ? (
        <>
          <h1>You are in a team already</h1>
          <p>
            You are in {own.name}, and this invite is for {invite.team}. A person can be in one team
            at a time. <Link href="/team">Leave your team</Link> first, or use another account.
          </p>
        </>
      ) : (
        <>
          <h1>Join {invite.team}</h1>
          <p>
            You are invited as {ROLE_WORDS[invite.role].toLowerCase()}. {ROLE_NOTES[invite.role]}
          </p>
          <JoinForm token={token} />
        </>
      )}
    </div>
  );
}
