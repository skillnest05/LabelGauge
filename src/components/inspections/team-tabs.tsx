import { Link } from '../link';

const TABS = [
  ['/inspections', 'Inspections'],
  ['/dashboard', 'Dashboard'],
  ['/team', 'Team'],
] as const;

/** Moves between the pages of a team. */
export function TeamTabs({ current, team }: { current: string; team?: string }) {
  return (
    <nav className="team-tabs no-print" aria-label="Team pages">
      <strong>{team ?? 'Your team'}</strong>
      {TABS.map(([path, name]) => (
        <Link key={path} href={path} aria-current={path === current ? 'page' : undefined}>
          {name}
        </Link>
      ))}
    </nav>
  );
}
