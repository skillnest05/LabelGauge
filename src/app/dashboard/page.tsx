import type { Metadata } from 'next';
import { Link } from '../../components/link';
import { formatDay } from '../../components/dates';
import { Bars, Columns, Panel, Tiles } from '../../components/inspections/charts';
import styles from '../../components/inspections/charts.module.css';
import { TeamTabs } from '../../components/inspections/team-tabs';
import { PageLink } from '../../components/page-link';
import { RULES } from '../../core/rules';
import { dayOf, startOfDay } from '../../inspections/filter';
import { companyKey, summarise } from '../../inspections/summary';
import { requireTeam } from '../../server/session';

export const metadata: Metadata = {
  title: 'Dashboard',
  robots: { index: false },
};

const DAY = 86_400_000;
const RANGES = [
  ['7', 'Last 7 days'],
  ['30', 'Last 30 days'],
  ['90', 'Last 90 days'],
  ['365', 'Last 12 months'],
] as const;
const MOST_SHOWN = 7;

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ days?: string | string[] }>;
}) {
  const { teamApi, team } = await requireTeam('/dashboard');
  const asked = (await searchParams).days;
  const [days] = RANGES.find(([value]) => value === asked) ?? RANGES[2];
  const now = new Date();
  const last = dayOf(now);
  const first = dayOf(new Date(now.getTime() - (Number(days) - 1) * DAY));
  const rows = await teamApi.rowsFor(team.member, { words: [], from: startOfDay(first) });
  const { inspected, outcomes, cases, violations, offenders, periods, waiting } = summarise(
    rows,
    first,
    last,
  );
  const listed = (more: Record<string, string> = {}, from = first, to = last) =>
    `/inspections?${new URLSearchParams({ from, to, ...more })}`;
  const judged = inspected - outcomes['not-checked'];
  const share = judged === 0 ? '–' : `${Math.round((outcomes.pass / judged) * 100)}%`;
  const isSupervisor = team.member.role === 'supervisor';

  return (
    <div className="wrap stack page">
      <TeamTabs current="/dashboard" team={team.name} />
      <h1>{isSupervisor ? 'What the team found' : 'What you found'}</h1>
      <nav className="choices no-print" aria-label="Time shown">
        {RANGES.map(([value, words]) => (
          <Link
            key={value}
            href={`/dashboard?days=${value}`}
            aria-current={value === days ? 'true' : undefined}
          >
            {words}
          </Link>
        ))}
      </nav>
      {inspected === 0 ? (
        <p>
          No inspections in this time. <Link href="/check">Inspect a product</Link>, or choose a
          longer time.
        </p>
      ) : (
        <>
          <Tiles
            items={[
              { label: 'Inspected', value: String(inspected), href: listed() },
              {
                label: 'Failed',
                value: String(outcomes.fail),
                href: listed({ result: 'fail' }),
              },
              { label: 'Passed every check', value: share, href: listed({ result: 'pass' }) },
              {
                label: 'Waiting for a decision',
                value: String(cases.open),
                href: listed({ status: 'open' }),
              },
              {
                label: 'Notices sent',
                value: String(cases['notice-sent']),
                href: listed({ status: 'notice-sent' }),
              },
            ]}
          />
          <div className={styles.grid}>
            <Panel title="Products that failed" id="over-time" isWide>
              <Columns
                periods={periods}
                hrefOf={({ from, to }) => listed({ result: 'fail' }, from, to)}
              />
            </Panel>
            <Panel title="Most common problems" id="problems">
              {violations.length === 0 ? (
                <p>No product failed a check.</p>
              ) : (
                <Bars
                  label="Failed checks, the most common first"
                  items={violations.slice(0, MOST_SHOWN).map(({ ruleId, count }) => ({
                    name: RULES.find(({ id }) => id === ruleId)?.title ?? ruleId,
                    count,
                    href: listed({ rule: ruleId }),
                  }))}
                />
              )}
            </Panel>
            <Panel title="Repeat offenders" id="offenders">
              {offenders.length === 0 ? (
                <p>No maker has two or more failed products.</p>
              ) : (
                <Bars
                  label="Makers by failed products, the most first"
                  items={offenders.slice(0, MOST_SHOWN).map(({ name, failed, inspected: all }) => ({
                    name,
                    count: failed,
                    note: `of ${all} inspected`,
                    href: listed({ q: companyKey(name) }),
                  }))}
                />
              )}
            </Panel>
            <Panel title="Waiting longest for a decision" id="waiting" isWide>
              {waiting.length === 0 ? (
                <p>No open cases.</p>
              ) : (
                <ul className={styles.waiting}>
                  {waiting.slice(0, 5).map(({ id, product, maker, createdAt }) => (
                    <li key={id}>
                      <PageLink href={`/inspections/${id}`}>{product}</PageLink>
                      <span>{maker}</span>
                      <span className="hint">since {formatDay(createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
