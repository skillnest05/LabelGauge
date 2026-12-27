import type { RuleId } from '../core/rules/types';
import { dayOf } from './filter';
import type { InspectionOutcome, InspectionRow, Status } from './types';

export interface Period {
  /** The first and last day, such as "2026-12-01". */
  from: string;
  to: string;
  inspected: number;
  failed: number;
}

export interface Offender {
  name: string;
  inspected: number;
  failed: number;
}

export interface Summary {
  inspected: number;
  outcomes: Record<InspectionOutcome, number>;
  cases: Record<Status, number>;
  /** Each rule with the number of products that failed it, the most common first. */
  violations: { ruleId: RuleId; count: number }[];
  /** Makers with two or more failed products, the worst first. */
  offenders: Offender[];
  periods: Period[];
  /** Cases that wait for a decision, the oldest first. */
  waiting: InspectionRow[];
}

const DAY = 86_400_000;
const timeOf = (day: string) => Date.parse(`${day}T00:00:00Z`);
const later = (day: string, days: number) =>
  new Date(timeOf(day) + days * DAY).toISOString().slice(0, 10);

/** "KAVERI Home-Care Pvt. Ltd." and "Kaveri Home Care Private Limited" are the same company. */
export function companyKey(name: string): string {
  return name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .replace(/\b(?:m s|private|pvt|limited|ltd|llp|inc|the)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The checks that already failed on an earlier pack of the same product. */
export function repeatedFailures(
  { createdAt, failed }: { createdAt: Date; failed: readonly RuleId[] },
  others: readonly { createdAt: Date; failed: readonly RuleId[] }[],
): RuleId[] {
  const earlier = others.filter((other) => other.createdAt < createdAt);
  return failed.filter((rule) => earlier.some((other) => other.failed.includes(rule)));
}

/** Counts what happened from the first to the last day, both included. */
export function summarise(rows: readonly InspectionRow[], first: string, last: string): Summary {
  const outcomes: Summary['outcomes'] = { fail: 0, review: 0, pass: 0, 'not-checked': 0 };
  const cases: Summary['cases'] = { open: 0, 'notice-sent': 0, resolved: 0, 'no-action': 0 };
  const violations = new Map<RuleId, number>();
  const makers = new Map<string, Offender>();
  const periods = emptyPeriods(first, last);
  for (const { outcome, status, failed, maker, createdAt } of rows) {
    outcomes[outcome]++;
    cases[status]++;
    for (const ruleId of failed) violations.set(ruleId, (violations.get(ruleId) ?? 0) + 1);

    const isFailed = outcome === 'fail' ? 1 : 0;
    const key = companyKey(maker);
    if (key) {
      const found = makers.get(key) ?? { name: maker, inspected: 0, failed: 0 };
      found.inspected++;
      found.failed += isFailed;
      makers.set(key, found);
    }
    const day = dayOf(createdAt);
    const period = periods.find(({ from, to }) => from <= day && day <= to);
    if (period) {
      period.inspected++;
      period.failed += isFailed;
    }
  }
  return {
    inspected: rows.length,
    outcomes,
    cases,
    violations: [...violations]
      .map(([ruleId, count]) => ({ ruleId, count }))
      .sort((a, b) => b.count - a.count || a.ruleId.localeCompare(b.ruleId)),
    offenders: [...makers.values()]
      .filter(({ failed }) => failed > 1)
      .sort((a, b) => b.failed - a.failed || a.name.localeCompare(b.name)),
    periods,
    waiting: rows
      .filter(({ status }) => status === 'open')
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
  };
}

/** Days for up to two weeks, weeks for up to a quarter, and months for anything longer. */
function emptyPeriods(first: string, last: string): Period[] {
  const days = Math.round((timeOf(last) - timeOf(first)) / DAY) + 1;
  const periods: Period[] = [];
  let from = first;
  while (from <= last) {
    const monthEnd = later(`${later(`${from.slice(0, 7)}-01`, 31).slice(0, 7)}-01`, -1);
    const end = days <= 14 ? from : days <= 92 ? later(from, 6) : monthEnd;
    const to = end < last ? end : last;
    periods.push({ from, to, inspected: 0, failed: 0 });
    from = later(to, 1);
  }
  return periods;
}
