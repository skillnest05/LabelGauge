import type { RuleId } from '../core/rules/types';
import {
  OUTCOMES,
  STATUSES,
  type InspectionOutcome,
  type InspectionRow,
  type Status,
} from './types';

/** What a list of inspections is narrowed down to. */
export interface InspectionFilter {
  /** Every one of these must be found in the product, barcode, maker, shop or place. */
  words: string[];
  /** Only this product. */
  barcode?: string;
  outcome?: InspectionOutcome;
  status?: Status;
  inspectorId?: string;
  /** Only products that failed this rule. */
  rule?: RuleId;
  /** From the start of the first day up to, but not including, `before`. */
  from?: Date;
  before?: Date;
}

const DAY = 86_400_000;
const INDIA = 5.5 * 3_600_000;

/** Midnight in India at the start of a day such as "2026-12-01". */
export const startOfDay = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - INDIA);

/** The day in India on which something happened, such as "2026-12-01". */
export const dayOf = (moment: Date) =>
  new Date(moment.getTime() + INDIA).toISOString().slice(0, 10);

export function searchable(...texts: string[]): string {
  return texts
    .join('\n')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\S\n]+/g, ' ');
}

/** What someone typed into a search box, as separate words. */
export const wordsIn = (typed: string): string[] =>
  searchable(typed)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8)
    .map((word) => word.slice(0, 60));

const isDay = (text: string | null): text is string =>
  text !== null && /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text));
const oneOf = <T extends string>(options: readonly T[], value: string | null): T | undefined =>
  options.find((option) => option === value);

/** Reads a filter from the address of a page. Anything that makes no sense is left out. */
export function filterFrom(params: URLSearchParams): InspectionFilter {
  const outcome = oneOf(OUTCOMES, params.get('result'));
  const status = oneOf(STATUSES, params.get('status'));
  const by = params.get('by');
  const rule = params.get('rule');
  const [from, to] = [params.get('from'), params.get('to')];
  return {
    words: wordsIn(params.get('q') ?? ''),
    ...(outcome && { outcome }),
    ...(status && { status }),
    ...(by && /^[\w-]{1,64}$/.test(by) && { inspectorId: by }),
    ...(rule && /^LG-\d{2}$/.test(rule) && { rule: rule as RuleId }),
    ...(isDay(from) && { from: startOfDay(from) }),
    ...(isDay(to) && { before: new Date(startOfDay(to).getTime() + DAY) }),
  };
}

/** Whether an inspection belongs in a list. The database applies the same conditions. */
export function matches(
  item: Pick<
    InspectionRow,
    'barcode' | 'outcome' | 'status' | 'inspectorId' | 'createdAt' | 'failed'
  > & {
    search: string;
  },
  { words, barcode, outcome, status, inspectorId, rule, from, before }: InspectionFilter,
): boolean {
  return (
    words.every((word) => item.search.includes(word)) &&
    (!barcode || item.barcode === barcode) &&
    (!outcome || item.outcome === outcome) &&
    (!status || item.status === status) &&
    (!inspectorId || item.inspectorId === inspectorId) &&
    (!rule || item.failed.includes(rule)) &&
    (!from || item.createdAt >= from) &&
    (!before || item.createdAt < before)
  );
}
