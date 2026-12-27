import { at, compareSize, mm, required, rupees, worst } from './shared';
import type { LabelFacts, NetQuantity, Outcome, Rule } from './types';
import { allowedUnits, expectedUnitPricePaise, isOneUnit, isUnitPriceCorrect } from './unit-price';

const V1_START = '2024-01-01';

const DOZEN = /(?<!\p{L})(?:dozens?|doz|दर्जन)(?![\p{L}\p{M}])/iu;
/** Not counted when it says "gross weight", which is a different meaning. */
const SCORE_OR_GROSS = /(?<!\p{L})(?:score|gross)(?!\p{L})(?!\s*(?:wt|weight|mass))/iu;
const WHEN_PACKED = /(?<!\p{L})(?:when|at (?:the )?time of) pack(?:ed|ing)(?!\p{L})/iu;
const DOUBTFUL_WORDS =
  /±|\+\/-|(?<!\p{L})(?:min|minimum|avg|average|about|around|nearly|approx|approximate|approximately|not less than|at least|up ?to|jumbo|giant|king size|family pack|economy pack|gross (?:wt|weight)|लगभग|न्यूनतम|औसत)(?![\p{L}\p{M}])/iu;

/** The last number and its unit, then whatever is printed after them. */
const AFTER_QUANTITY = /^.*\d\s*[\p{L}\p{M}]+\.?(?<rest>.*)$/su;

/** Other words printed right after a weight, volume or length, such as "3 m Flexible and safe". */
function wordsAfter({ kind, text }: NetQuantity): string {
  if (kind === 'count') return '';
  const rest = AFTER_QUANTITY.exec(text.replace(/\([^)]*\)/g, ' '))?.groups?.['rest'] ?? '';
  const words = tidy(rest.replace(WHEN_PACKED, ' ').replace(DOUBTFUL_WORDS, ' ')).trim();
  return /\p{L}{3}/u.test(words) && !/^(?:net|only|each|when)$/i.test(words) ? words : '';
}

function tidy(text: string): string {
  return text.replace(/\s+/g, ' ');
}

/** Runs a check that needs the net quantity. LG-04 already reports a missing or unconfirmed one. */
function withQuantity(facts: LabelFacts, check: (quantity: NetQuantity) => Outcome): Outcome[] {
  const field = facts.fields.netQuantity;
  if (field.state !== 'present') {
    return [{ verdict: 'not-applicable', message: 'Checked once the net quantity is confirmed.' }];
  }
  return [at('netQuantity', field, check(field.value))];
}

function checkUnitPrice({ fields }: LabelFacts): Outcome {
  const quantityField = fields.netQuantity;
  if (quantityField.state !== 'present' || quantityField.value.amountMilli === 0) {
    return {
      verdict: 'review',
      message: 'The unit price cannot be checked without the net quantity.',
    };
  }
  const quantity = quantityField.value;
  const units = allowedUnits(quantity);
  const atExactLimit = units.length > 1;
  const exactLimitNote =
    'The rule covers less than and more than this quantity, but not exactly this quantity.';

  if (fields.unitPrice.state === 'missing') {
    if (isOneUnit(quantity)) {
      return { verdict: 'not-applicable', message: 'Not needed, because it would equal the MRP.' };
    }
    if (atExactLimit)
      return { verdict: 'review', message: `No unit price is shown. ${exactLimitNote}` };
  }

  return required('unitPrice', fields.unitPrice, 'unit price', (shown) => {
    const unit = units.find((allowed) => allowed === shown.per);
    if (!unit) {
      return { verdict: 'fail', message: `The unit price must be per ${units.join(' or per ')}.` };
    }
    if (fields.mrp.state !== 'present') {
      return { verdict: 'review', message: 'The unit price cannot be checked without the MRP.' };
    }

    const mrpPaise = fields.mrp.value.paise;
    const sizes = {
      expected: `${rupees(expectedUnitPricePaise(mrpPaise, quantity, unit))} per ${unit}`,
      actual: `${rupees(shown.paise)} per ${unit}`,
    };
    if (!isUnitPriceCorrect(mrpPaise, quantity, shown)) {
      return {
        verdict: 'fail',
        message: 'The unit price does not match the MRP and net quantity.',
        ...sizes,
      };
    }
    if (atExactLimit) return { verdict: 'review', message: exactLimitNote, ...sizes };
    if (shown.paise === 0) {
      return { verdict: 'review', message: 'The unit price rounds to zero.', ...sizes };
    }
    return { verdict: 'pass', message: 'The unit price is correct.', ...sizes };
  });
}

function checkClearSpace(facts: LabelFacts): Outcome {
  const field = facts.fields.netQuantity;
  const letters = field.state === 'present' ? field.letters : undefined;
  const space = field.state === 'present' ? field.value.clearSpace : undefined;
  const nextWords = field.state === 'present' ? wordsAfter(field.value) : '';
  if (letters?.state !== 'measured' || letters.digitsMm === undefined || !space) {
    return { verdict: 'review', message: 'The space around the net quantity was not measured.' };
  }

  const numeral = letters.digitsMm;
  const { errorMm } = letters;
  const sides = [
    { side: 'above', space: space.aboveMm, needed: numeral },
    { side: 'below', space: space.belowMm, needed: numeral },
    { side: 'left', space: space.leftMm, needed: 2 * numeral },
    { side: 'right', space: space.rightMm, needed: 2 * numeral },
  ].map((item) => ({
    ...item,
    verdict:
      item.space === null ? ('pass' as const) : compareSize(item.space, item.needed, errorMm),
  }));

  const verdict = worst(sides.map((item) => item.verdict));
  if (verdict === 'pass' && space.hasGraphics) {
    return {
      verdict: 'review',
      message:
        'A picture, line or colour change is close to the net quantity. Check that it says nothing.',
    };
  }
  if (verdict === 'pass' && nextWords !== '') {
    return {
      verdict: 'review',
      message: `Check "${nextWords}". Other words must not be this close to the net quantity.`,
    };
  }
  if (verdict === 'pass') {
    return { verdict, message: 'There is enough clear space around the net quantity.' };
  }
  const problems = sides.filter((item) => item.verdict === verdict);
  return {
    verdict,
    message:
      verdict === 'fail'
        ? 'Text or graphics are too close to the net quantity.'
        : 'The space around the net quantity is too close to the limit to be sure.',
    expected: problems.map((item) => `${item.side}: at least ${mm(item.needed)}`).join(', '),
    actual: problems.map((item) => `${item.side}: ${mm(item.space ?? 0)}`).join(', '),
  };
}

export const quantityRules: Rule[] = [
  {
    id: 'LG-04',
    title: 'Net quantity',
    clause: 'Rule 6(1)(c)',
    effectiveFrom: V1_START,
    check({ fields }) {
      return [
        required('netQuantity', fields.netQuantity, 'net quantity', ({ amountMilli }) =>
          amountMilli === 0
            ? { verdict: 'fail', message: 'The net quantity must be more than zero.' }
            : { verdict: 'pass', message: 'The net quantity is shown.' },
        ),
      ];
    },
  },
  {
    id: 'LG-05',
    title: 'Unit of quantity',
    clause: 'Rule 13(2), 13(3) and 13(5)',
    effectiveFrom: V1_START,
    check: (facts) =>
      withQuantity(facts, (quantity) => {
        const units = allowedUnits(quantity);
        const isAllowed = units.some((unit) => unit === quantity.unitShown);
        const expected = units.join(' or ');
        return isAllowed
          ? { verdict: 'pass', message: 'The net quantity uses the right unit.' }
          : {
              verdict: 'fail',
              message:
                quantity.kind === 'count'
                  ? 'Say what is being counted, such as "10 pieces" or "10 units".'
                  : `The net quantity must be given in ${expected}.`,
              expected,
              actual: quantity.unitShown,
            };
      }),
  },
  {
    id: 'LG-06',
    title: 'No dozen, score or gross',
    clause: 'Rule 13(4)',
    effectiveFrom: V1_START,
    check({ fields, otherText }) {
      const { netQuantity } = fields;
      const quantityText = netQuantity.state === 'present' ? netQuantity.value.text : '';
      if (DOZEN.test(quantityText)) {
        return [
          at('netQuantity', netQuantity, {
            verdict: 'fail',
            message: 'Give the number itself. "Dozen" is not allowed.',
          }),
        ];
      }
      // Searched one at a time, so the end of one text never reads into the start of the next.
      const texts = [quantityText, otherText].map(tidy);
      const find = (pattern: RegExp) => texts.map((text) => pattern.exec(text)?.[0]).find(Boolean);
      const word = find(DOZEN) ?? find(SCORE_OR_GROSS);
      return [
        word
          ? {
              verdict: 'review',
              message: `Check "${word}". It is not allowed as a number on a pack.`,
            }
          : { verdict: 'pass', message: 'No words such as "dozen" were found.' },
      ];
    },
  },
  {
    id: 'LG-07',
    title: 'Clear quantity wording',
    clause: 'Rule 11(2) to 11(4) and 12(6)',
    effectiveFrom: V1_START,
    check: (facts) =>
      withQuantity(facts, ({ text }) => {
        const wording = tidy(text);
        if (WHEN_PACKED.test(wording) && !facts.product.mayUseWhenPacked) {
          return {
            verdict: 'fail',
            message: '"When packed" is allowed only for goods listed in the Third Schedule.',
          };
        }
        const word = wording.match(DOUBTFUL_WORDS)?.[0];
        return word
          ? { verdict: 'review', message: `"${word}" may mislead buyers about the quantity.` }
          : { verdict: 'pass', message: 'The quantity wording is clear.' };
      }),
  },
  {
    id: 'LG-10',
    title: 'Unit price',
    clause: 'Rule 6(11)',
    effectiveFrom: V1_START,
    check: (facts) => [checkUnitPrice(facts)],
  },
  {
    id: 'LG-14',
    title: 'Clear space around the quantity',
    clause: 'Rule 8(1)',
    effectiveFrom: V1_START,
    check: (facts) => [at('netQuantity', facts.fields.netQuantity, checkClearSpace(facts))],
  },
];
