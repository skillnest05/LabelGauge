import type { LabelFacts, Outcome, Rule, RuleId } from './types';

/**
 * Rule 6(10): a shopping site must show the declarations of rule 6(1), except the month and year.
 * Contact details, rule 6(2), and the unit price, rule 6(11), are not among them.
 */
const ON_LISTINGS: Partial<Record<RuleId, string>> = {
  'LG-01': 'Rule 6(10) and 6(1)(a)',
  'LG-02': 'Rule 6(10) and 6(1)(aa)',
  'LG-03': 'Rule 6(10) and 6(1)(b)',
  'LG-04': 'Rule 6(10) and 6(1)(c)',
  'LG-05': 'Rule 6(10) and 13',
  'LG-06': 'Rule 6(10) and 13(4)',
  'LG-07': 'Rule 6(10) and 11',
  'LG-08': 'Rule 6(10)',
  'LG-09': 'Rule 6(10) and 6(1)(e)',
  'LG-10': 'Rule 6(10) and 6(11)',
  'LG-11': 'Rule 6(10) and 6(2)',
  'LG-20': 'Rule 6(10) and 6(1)(f)',
  'LG-21': 'Rule 6(10) and 6(1)(da)',
  'LG-22': 'Rule 6(10) and 18(2-A)',
  'LG-23': 'Rule 6(10), 6(1)(e) and 12(6)',
};

const NOT_NEEDED: Partial<Record<RuleId, string>> = {
  'LG-08': 'A listing does not have to show the month and year. The pack does.',
  'LG-11': 'Rule 6(10) does not ask for these on a listing. The pack needs them.',
};

/** The rule as it applies to a listing, or `undefined` if it is only about packs. */
export function forListing(rule: Rule): Rule | undefined {
  const clause = ON_LISTINGS[rule.id];
  if (!clause) return undefined;
  const note = NOT_NEEDED[rule.id];
  return {
    ...rule,
    clause,
    check: note
      ? () => [{ verdict: 'not-applicable', message: note }]
      : (facts, packedOn) =>
          rule.check(facts, packedOn).map((item) => asListing(rule, item, facts)),
  };
}

/**
 * A missing detail fails. The rules on how a detail is written were made for packs, so a detail that
 * is there but written wrongly gives Needs review.
 */
function asListing({ id }: Rule, outcome: Outcome, { fields }: LabelFacts): Outcome {
  if (id === 'LG-10' && fields.unitPrice.state === 'missing') {
    const message = 'Rule 6(10) does not ask for this on a listing. The pack needs it.';
    return { verdict: 'not-applicable', message };
  }
  if (id === 'LG-21' && fields.bestBefore.state === 'missing' && outcome.verdict === 'fail') {
    // The rule leaves out only the month and year of manufacture, but this date changes too.
    const message = 'The date differs from pack to pack. Confirm how the listing should show it.';
    return { ...outcome, verdict: 'review', message };
  }
  const isMissing = outcome.field !== undefined && fields[outcome.field].state === 'missing';
  if (outcome.verdict !== 'fail' || isMissing) return outcome;
  return { ...outcome, verdict: 'review' };
}
