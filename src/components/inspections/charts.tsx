import type { ReactNode } from 'react';
import type { Period } from '../../inspections/summary';
import { formatDate } from '../dates';
import { PageLink } from '../page-link';
import styles from './charts.module.css';

/** The big numbers at the top. */
export function Tiles({ items }: { items: { label: string; value: string; href: string }[] }) {
  return (
    <dl className={styles.tiles}>
      {items.map(({ label, value, href }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            <PageLink href={href}>{value}</PageLink>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Ranked bars with the number at the end of each. Every bar opens the inspections behind it. */
export function Bars({
  label,
  items,
}: {
  label: string;
  items: { name: string; count: number; note?: string; href: string }[];
}) {
  const most = Math.max(1, ...items.map(({ count }) => count));
  return (
    <ol className={styles.bars} aria-label={label}>
      {items.map(({ name, count, note, href }) => (
        <li key={name}>
          <PageLink href={href}>{name}</PageLink>
          <span className={styles.track}>
            <span className={styles.bar} style={{ width: `${(count / most) * 100}%` }} />
            <span className={styles.count}>
              {count}
              {note && <span className="hint"> {note}</span>}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}

const short = (day: string, isMonth: boolean) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', {
    ...(!isMonth && { day: 'numeric' }),
    month: 'short',
    timeZone: 'UTC',
  });
const spoken = ({ from, to }: Period) =>
  from === to ? formatDate(from) : `${formatDate(from)} to ${formatDate(to)}`;

/** Failed products over time. The same numbers are in a table below it. */
export function Columns({
  periods,
  hrefOf,
}: {
  periods: Period[];
  hrefOf: (period: Period) => string;
}) {
  const most = Math.max(1, ...periods.map(({ failed }) => failed));
  const top = most <= 4 ? most : Math.ceil(most / 2) * 2;
  const isMonths = periods.some(({ from, to }) => Date.parse(to) - Date.parse(from) > 7 * 864e5);
  // Leaves out some names, so that they never run into each other on a phone.
  const step = Math.ceil(periods.length / 5);
  return (
    <figure className={styles.figure}>
      <div className={styles.plot}>
        <span className={styles.axis} aria-hidden="true">
          <span>{top}</span>
          {top % 2 === 0 && <span>{top / 2}</span>}
          <span>0</span>
        </span>
        <ol className={styles.columns} data-half={top % 2 === 0}>
          {periods.map((period, i) => (
            <li key={period.from}>
              <PageLink
                href={hrefOf(period)}
                aria-label={`${spoken(period)}: ${period.failed} failed of ${period.inspected} inspected`}
              >
                <span
                  className={styles.column}
                  style={{ height: `${(period.failed / top) * 100}%` }}
                />
                <span className={styles.tip} data-side={i * 2 < periods.length ? 'left' : 'right'}>
                  <strong>{period.failed} failed</strong>
                  <span>of {period.inspected} inspected</span>
                  <span>{spoken(period)}</span>
                </span>
              </PageLink>
              <span className={styles.tick} aria-hidden="true">
                {i % step === 0 && short(period.from, isMonths)}
              </span>
            </li>
          ))}
        </ol>
      </div>
      <details>
        <summary>Show as a table</summary>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Period</th>
              <th scope="col">Inspected</th>
              <th scope="col">Failed</th>
            </tr>
          </thead>
          <tbody>
            {periods.map((period) => (
              <tr key={period.from}>
                <th scope="row">
                  <PageLink href={hrefOf(period)}>{spoken(period)}</PageLink>
                </th>
                <td>{period.inspected}</td>
                <td>{period.failed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

export function Panel({
  title,
  id,
  isWide = false,
  children,
}: {
  title: string;
  id: string;
  isWide?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={`glass stack ${styles.panel} ${isWide ? styles.wide : ''}`}
      aria-labelledby={id}
    >
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}
