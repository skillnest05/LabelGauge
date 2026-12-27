import type { Metadata } from 'next';
import { addressOf, askedFrom, FilterForm } from '../../components/inspections/filter-form';
import { InspectionList } from '../../components/inspections/inspection-list';
import { TeamTabs } from '../../components/inspections/team-tabs';
import { PageLink } from '../../components/page-link';
import { filterFrom } from '../../inspections/filter';
import { isCursor } from '../../server/http';
import { requireTeam } from '../../server/session';

export const metadata: Metadata = {
  title: 'Inspections',
  robots: { index: false },
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const { teamApi, team } = await requireTeam('/inspections');
  const asked = askedFrom(params);
  const isFiltered = Object.values(asked).some(Boolean);
  const filter = filterFrom(new URL(addressOf('/', asked), 'https://page').searchParams);
  const cursor = isCursor(params.cursor) ? params.cursor : undefined;
  const isSupervisor = team.member.role === 'supervisor';
  const [{ rows, next }, { members }] = await Promise.all([
    teamApi.listFor(team.member, filter, cursor),
    isSupervisor ? teamApi.peopleFor(team.member) : { members: [] },
  ]);
  return (
    <div className="wrap narrow stack page">
      <TeamTabs current="/inspections" team={team.name} />
      <h1>Inspections</h1>
      <div className="actions no-print">
        <PageLink className="button primary" href="/check">
          Inspect a product
        </PageLink>
        {rows.length > 0 && (
          <a className="button" href={addressOf('/api/inspections/export', asked)} download>
            Download for Excel
          </a>
        )}
      </div>
      {(rows.length > 0 || isFiltered) && (
        <FilterForm path="/inspections" asked={asked} people={members} />
      )}
      {rows.length === 0 ? (
        <p role="status">
          {isFiltered
            ? 'Nothing matches. Use fewer words, or clear the filters.'
            : 'Nothing recorded yet. Check a pack or an online listing, then choose “An inspection for my team” when you save it.'}
        </p>
      ) : (
        <InspectionList
          label="Inspections, newest first"
          rows={rows}
          withInspector={isSupervisor}
        />
      )}
      <div className="actions">
        {cursor && (
          <PageLink className="button" href={addressOf('/inspections', asked)}>
            Newest inspections
          </PageLink>
        )}
        {next && (
          <PageLink className="button" href={addressOf('/inspections', asked, { cursor: next })}>
            Older inspections
          </PageLink>
        )}
      </div>
    </div>
  );
}
