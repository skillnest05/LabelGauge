import { contradictionRules } from './contradictions';
import { detailRules } from './details';
import { legibilityRules } from './legibility';
import { forListing } from './listing';
import { placementRules } from './placement';
import { quantityRules } from './quantity';
import { worst } from './shared';
import { someProductRules } from './some-products';
import { stickerRules } from './stickers';
import type { CheckResult, Finding, LabelFacts, Rule } from './types';

/** Date of the latest amendment covered: G.S.R. 826(E), 21 September 2026. */
export const RULES_VERSION = '2026-09-21';

/** The unit price rule took its current form on this date. */
const FIRST_SUPPORTED_DATE = '2024-01-01';

// Plain comparing, because localeCompare loads language data and holds up the home page on a phone.
export const RULES: readonly Rule[] = [
  ...detailRules,
  ...quantityRules,
  ...legibilityRules,
  ...placementRules,
  ...stickerRules,
  ...someProductRules,
  ...contradictionRules,
].sort((a, b) => (a.id < b.id ? -1 : 1));

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isRealDate(text: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number) as [number, number, number];
  const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = month === 2 && isLeapYear ? 29 : (DAYS_IN_MONTH[month - 1] ?? 0);
  return day >= 1 && day <= days;
}

const WHOLE_NUMBERS = new Set(['paise', 'amountMilli']);

/** A bad number such as NaN makes every comparison false, which could look like a pass. */
function assertValidNumbers(value: unknown, path = 'facts'): void {
  if (typeof value === 'number') {
    const key = path.slice(path.lastIndexOf('.') + 1);
    const isValid = Number.isFinite(value) && value >= 0;
    if (!isValid || (WHOLE_NUMBERS.has(key) && !Number.isSafeInteger(value))) {
      throw new RangeError(`${path} is not a valid number: ${value}`);
    }
  } else if (typeof value === 'object' && value !== null) {
    for (const [key, item] of Object.entries(value)) {
      // Artwork can start slightly outside the page, so positions may be negative.
      if (key !== 'evidence') assertValidNumbers(item, `${path}.${key}`);
    }
  }
}

function assertPanelHasSize({ panel }: LabelFacts): void {
  for (const [key, value] of Object.entries(panel ?? {})) {
    if (value === 0) throw new RangeError(`panel.${key} must be more than zero`);
  }
}

/** Rule 26(a): packs of 10 g or 10 ml and under are exempt, with exceptions. */
function isExemptSmallPack({ product, fields }: LabelFacts, packedOn: string): boolean {
  if (fields.netQuantity.state !== 'present') return false;
  const { kind, amountMilli } = fields.netQuantity.value;
  const isSmall =
    (kind === 'mass' || kind === 'volume') && amountMilli > 0 && amountMilli <= 10_000;
  if (!isSmall || product.special === 'tobacco') return false;
  return product.special !== 'pan-masala' || packedOn < '2026-02-01';
}

/**
 * Checks a label against the rules in force on its packing date.
 * The same facts and date always give the same result.
 *
 * @throws {RangeError} if the date or any number in the facts is not valid.
 */
export function checkLabel(facts: LabelFacts, packedOn: string): CheckResult {
  if (!isRealDate(packedOn)) throw new RangeError(`Not a real date (YYYY-MM-DD): "${packedOn}"`);
  assertValidNumbers(facts);
  assertPanelHasSize(facts);

  const base = { rulesVersion: RULES_VERSION, packedOn, source: facts.source };
  if (packedOn < FIRST_SUPPORTED_DATE) {
    const reason = 'LabelGauge covers packs from 1 January 2024.';
    return { ...base, status: 'unsupported', reason };
  }
  if (facts.product.category === 'unsupported') {
    const reason = 'Different rules apply to this kind of product.';
    return { ...base, status: 'unsupported', reason };
  }
  if (isExemptSmallPack(facts, packedOn)) {
    const reason = 'Packs of 10 g or 10 ml and under are exempt.';
    return { ...base, status: 'exempt', clause: 'Rule 26(a)', reason };
  }

  if (!facts.panel && facts.source === 'artwork') throw new RangeError('Artwork needs a panel');
  const inForce = RULES.filter(
    (rule) => rule.effectiveFrom <= packedOn && packedOn <= (rule.effectiveTo ?? packedOn),
  );
  const rules =
    facts.source === 'listing' ? inForce.flatMap((rule) => forListing(rule) ?? []) : inForce;
  const findings: Finding[] = rules.flatMap((rule) =>
    rule
      .check(facts, packedOn)
      .map((outcome) => ({ ruleId: rule.id, clause: rule.clause, ...outcome })),
  );

  const verdict = worst(findings.map((finding) => finding.verdict));
  return {
    ...base,
    status: 'checked',
    // Nothing applying is not a pass.
    verdict: verdict === 'not-applicable' ? 'review' : verdict,
    findings,
  };
}
