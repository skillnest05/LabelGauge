import { FIELD_LABELS } from '../components/checker/wording';
import { RULES } from '../core/rules/engine';
import type { CheckResult, Finding, Verdict } from '../core/rules/types';

/** These rules look at several details, so the title says which one. */
const PER_DETAIL = new Set(['LG-12', 'LG-13', 'LG-15']);

/** What was checked, such as "Letter height: MRP". */
export function titleOf({ ruleId, field }: Finding): string {
  const title = RULES.find((rule) => rule.id === ruleId)?.title ?? ruleId;
  if (!field || !PER_DETAIL.has(ruleId)) return title;
  return `${title.split(' of ')[0]}: ${FIELD_LABELS[field].toLowerCase().replace('mrp', 'MRP')}`;
}

/** Where a problem is, to end a headline. */
export const WHERE = {
  artwork: 'to fix before you print',
  photo: 'on this pack',
  listing: 'on this listing',
} as const;

/** The result in one line. */
export function headline(result: CheckResult): string {
  if (result.status === 'exempt') return 'This pack is exempt';
  if (result.status === 'unsupported') return 'LabelGauge does not cover this product';
  const count = (verdict: Verdict) =>
    result.findings.filter((finding) => finding.verdict === verdict).length;
  const things = (number: number) => `${number} ${number === 1 ? 'problem' : 'problems'}`;
  if (result.verdict === 'fail') {
    return `${things(count('fail'))} ${WHERE[result.source ?? 'artwork']}`;
  }
  if (result.verdict === 'review') {
    const number = count('review');
    return `No failures found, but ${number === 1 ? '1 thing needs' : `${number} things need`} your review`;
  }
  return 'Every check passed';
}

/** The failed checks in the order they are numbered, in the list and on the artwork. */
export const failedChecks = (findings: readonly Finding[]) =>
  findings.filter((finding) => finding.verdict === 'fail');
