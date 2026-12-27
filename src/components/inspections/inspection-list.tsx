import type { InspectionRow } from '../../inspections/types';
import { VerdictIcon } from '../checker/report';
import { formatDay } from '../dates';
import { PageLink } from '../page-link';
import styles from './inspections.module.css';
import { OUTCOME_WORDS, STATUS_WORDS, toneOf } from './words';

/** Inspections with their result and case, each linked to its own page. */
export function InspectionList({
  label,
  rows,
  withInspector,
}: {
  label: string;
  rows: InspectionRow[];
  withInspector: boolean;
}) {
  return (
    <ul className="rows" aria-label={label}>
      {rows.map((row) => (
        <li key={row.id}>
          <VerdictIcon verdict={toneOf(row.outcome)} />
          <span className="grow">
            <PageLink href={`/inspections/${row.id}`}>{row.product}</PageLink>
            <span className="hint">
              {[row.maker, row.shop, row.place].filter(Boolean).join(', ')}
            </span>
            <span className="hint">
              {formatDay(row.createdAt)}
              {withInspector && `, by ${row.inspectorName}`}
            </span>
          </span>
          <span className={styles.outcome}>
            <strong>{OUTCOME_WORDS[row.outcome]}</strong>
            <span className={styles.status} data-status={row.status}>
              <span className="visually-hidden">Case: </span>
              {STATUS_WORDS[row.status]}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
