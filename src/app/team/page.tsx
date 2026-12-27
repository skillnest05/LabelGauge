import type { Metadata } from 'next';
import { InviteSection, PeopleSection } from '../../components/inspections/people-section';
import { StartTeam } from '../../components/inspections/start-team';
import { TeamTabs } from '../../components/inspections/team-tabs';
import { requireUser } from '../../server/session';

export const metadata: Metadata = {
  title: 'Team',
  robots: { index: false },
};

export default async function Page() {
  const { teamApi, userId } = await requireUser('/team');
  const team = await teamApi.teamFor(userId);
  if (!team) {
    return (
      <div className="wrap narrow stack page">
        <h1>Record inspections with a team</h1>
        <p>
          Check a product in a shop or online, keep the result with photos, and follow each case
          until it is settled. A team can be one person or a whole office.
        </p>
        <section className="stack section" aria-labelledby="start">
          <h2 id="start">Start a team</h2>
          <p>You become its supervisor, and can invite inspectors and other supervisors.</p>
          <div className="glass">
            <StartTeam />
          </div>
        </section>
        <section className="stack section" aria-labelledby="invited">
          <h2 id="invited">Were you invited?</h2>
          <p>Open the link you were given in this browser. It brings you into the right team.</p>
        </section>
      </div>
    );
  }
  const { members, invites } = await teamApi.peopleFor(team.member);
  const isSupervisor = team.member.role === 'supervisor';
  return (
    <div className="wrap narrow stack page">
      <TeamTabs current="/team" team={team.name} />
      <h1>Team</h1>
      <PeopleSection
        people={members.map(({ id, name, role }) => ({ id, name, role }))}
        ownId={userId}
        isSupervisor={isSupervisor}
      />
      {isSupervisor && (
        <InviteSection
          invites={invites.map((invite) => ({
            ...invite,
            expiresAt: invite.expiresAt.toISOString(),
          }))}
        />
      )}
    </div>
  );
}
