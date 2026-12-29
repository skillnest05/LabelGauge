import { TeamTabs } from './inspections/team-tabs';

/** Shown at once, while the server looks things up. */
export function Opening({ title, tab }: { title: string; tab?: string }) {
  return (
    <div className="wrap narrow stack page">
      {tab && <TeamTabs current={tab} />}
      <h1>{title}</h1>
      <p role="status">Opening…</p>
    </div>
  );
}
