import { isBlank, mayUseQr, required, withPlainDigits } from './shared';
import type { Outcome, Rule } from './types';

const V1_START = '2024-01-01';

/** A number with a metric unit of length after it, such as "90 cm" or "1.5m". */
const METRIC_LENGTH = /\d\s*(?:mm|cm|m|met(?:er|re)s?|मिमी|सेमी|मी|मीटर)(?!\p{L}|\p{M})/iu;

const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
const DAY = '(?:0?[1-9]|[12]\\d|3[01])';
const GAP = '[\\s./,-]*';
/** Day, month and year in any usual order. A month in digits needs a mark on each side. */
export const FULL_DATE = new RegExp(
  [
    `(?<!\\d)${DAY}[\\s./-]+(?:0?[1-9]|1[0-2])[\\s./-]+(?:20)?\\d{2}(?!\\d)`,
    `(?<!\\d)${DAY}(?:st|nd|rd|th)?${GAP}${MONTH}${GAP}(?:20)?\\d{2}(?!\\d)`,
    `${MONTH}\\s*${DAY}(?:st|nd|rd|th)?[\\s,]+20\\d{2}(?!\\d)`,
    `(?<!\\d)20\\d{2}[./-](?:0?[1-9]|1[0-2])[./-]${DAY}(?!\\d)`,
  ].join('|'),
  'i',
);

function checkDimensions({ text }: { text: string }): Outcome {
  const plain = withPlainDigits(text);
  if (!/\d/.test(plain)) {
    return { verdict: 'fail', message: 'The dimensions must be given as numbers.' };
  }
  return METRIC_LENGTH.test(plain)
    ? { verdict: 'pass', message: 'The dimensions are shown.', actual: text }
    : {
        verdict: 'review',
        message: 'Give the dimensions in centimetres, metres or millimetres.',
        actual: text,
      };
}

function checkBestBefore({ text }: { text: string }): Outcome {
  if (isBlank(text)) return { verdict: 'fail', message: 'The best before date is blank.' };
  return FULL_DATE.test(withPlainDigits(text))
    ? { verdict: 'pass', message: 'The best before date is shown.', actual: text }
    : {
        verdict: 'review',
        message: 'The rule asks for the date, month and year. Confirm that all three are shown.',
        actual: text,
      };
}

/** Details that only some products need. */
export const someProductRules: Rule[] = [
  {
    id: 'LG-20',
    title: 'Dimensions of the product',
    clause: 'Rule 6(1)(f) and 14 to 17',
    effectiveFrom: V1_START,
    check({ product, fields: { dimensions } }) {
      if (product.sizeMatters === false) {
        const message = 'The size of this product does not matter to buyers.';
        return [{ verdict: 'not-applicable', message }];
      }
      if (product.sizeMatters === null) {
        const message =
          'Confirm whether buyers need the size, as for towels, foil, bags and boxes.';
        return [{ verdict: 'review', message }];
      }
      if (dimensions.state === 'missing' && mayUseQr(product)) {
        return [{ verdict: 'pass', message: 'The dimensions may be given in the QR code.' }];
      }
      return [required('dimensions', dimensions, 'size of the product', checkDimensions)];
    },
  },
  {
    id: 'LG-21',
    title: 'Best before date',
    clause: 'Rule 6(1)(da)',
    effectiveFrom: V1_START,
    check({ product, fields: { bestBefore } }) {
      if (product.category === 'food' || product.category === 'cosmetic') {
        const law = product.category === 'food' ? 'Food safety law' : 'The Drugs Rules, 1945';
        const message = `${law} sets this date, so this rule does not apply. Check it separately.`;
        return [{ verdict: 'not-applicable', message }];
      }
      if (product.category === 'electronic' || product.goesOff === false) {
        const message = 'Only products that can become unfit to eat, drink or chew need this.';
        return [{ verdict: 'not-applicable', message }];
      }
      if (product.goesOff === null) {
        const message =
          'Confirm whether it can become unfit to eat, drink or chew after some time.';
        return [{ verdict: 'review', message }];
      }
      return [required('bestBefore', bestBefore, 'best before date', checkBestBefore)];
    },
  },
];
