import { at, rupees, withPlainDigits } from './shared';
import type { LabelFacts, NetQuantity, Outcome, QuantityKind, Rule } from './types';

const V1_START = '2024-01-01';

const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const YEAR = '(20\\d{2}|\\d{2})(?!\\d)';
const GAP = '[\\s./,-]*';
/** From the most exact way to write a date to the least, with month and year caught. */
const DATES: { form: RegExp; month: number; year: number }[] = [
  { form: /(?<!\d)(20\d{2})[./-](0?[1-9]|1[0-2])(?!\d)/, month: 2, year: 1 },
  { form: RegExp(`(?<!\\d)\\d{1,2}[\\s./-]+(0?[1-9]|1[0-2])[\\s./-]+${YEAR}`), month: 1, year: 2 },
  { form: RegExp(`(${MONTHS.join('|')})[a-z]*${GAP}${YEAR}`, 'i'), month: 1, year: 2 },
  { form: RegExp(`(?<![\\d./-])(0?[1-9]|1[0-2])\\s?[./-]\\s?${YEAR}`), month: 1, year: 2 },
];

/** Counts months, so that two dates can be compared. `undefined` for words such as "24 months". */
function monthIn(text: string): number | undefined {
  const plain = withPlainDigits(text);
  for (const { form, month, year } of DATES) {
    const match = form.exec(plain);
    if (!match) continue;
    const name = MONTHS.indexOf((match[month] ?? '').slice(0, 3).toLowerCase()) + 1;
    const [m, y] = [name || Number(match[month]), Number(match[year])];
    return (y < 100 ? 2000 + y : y) * 12 + m;
  }
  return undefined;
}

const LAST_DATE =
  /(?<!\p{L})(?:best before|use by|use before|expiry|expires|exp\.? ?date)(?!\p{L})/iu;

function lastDateProblems({ fields, otherText }: LabelFacts): Outcome[] {
  const { madeOn, bestBefore } = fields;
  if (madeOn.state !== 'present') return [];
  const made = madeOn.value.year * 12 + madeOn.value.month;
  const isEarlier = (text: string) => (monthIn(text) ?? Infinity) < made;
  const message =
    'The last date to use it is before the date of manufacture. One of them is wrong.';
  if (bestBefore.state === 'present') {
    const { text } = bestBefore.value;
    return isEarlier(text)
      ? [at('bestBefore', bestBefore, { verdict: 'fail', message, actual: text })]
      : [];
  }
  const line = otherText.split('\n').find((text) => {
    const found = LAST_DATE.exec(text);
    return found && isEarlier(text.slice(found.index));
  });
  return line ? [{ verdict: 'review', message, actual: line.trim() }] : [];
}

/** A price beside the word MRP. A price for each gram or piece is something else. */
const MRP =
  /(?<!\p{L})m\.?\s?r\.?\s?p\.?(?!\p{L})[^\d\n]{0,40}(\d[\d,]*(?:\.\d{1,2})?)(?![\d.]|\s*(?:\/|per(?!\p{L})))/giu;

function priceProblems({ source, fields: { mrp }, otherText }: LabelFacts): Outcome[] {
  // A product page also shows the prices of other products.
  if (mrp.state !== 'present' || source === 'listing') return [];
  const others = [...withPlainDigits(otherText).matchAll(MRP)]
    .map(([, price = '']) => Math.round(Number(price.replace(/,/g, '')) * 100))
    .filter((paise) => paise > 0 && paise !== mrp.value.paise);
  return others.slice(0, 1).map((paise) =>
    at('mrp', mrp, {
      verdict: 'review',
      message: 'Another MRP is on the pack. The same product may not have two.',
      expected: rupees(mrp.value.paise),
      actual: rupees(paise),
    }),
  );
}

const NET =
  /(?<!\p{L})net\s*(?:qty|quantity|wt|weight|contents?|vol|volume)?\.?\s*[:-]?\s*(\d+(?:\.\d+)?)\s*(kg|kgs|g|gm|gms|grams?|ml|l|ltr|litres?|liters?)(?!\p{L})/giu;

function amountOf(number: string, unit: string): { kind: QuantityKind; amountMilli: number } {
  const name = unit.toLowerCase();
  const isLarge = name.startsWith('k') || name.startsWith('l');
  return {
    kind: name === 'ml' || name.startsWith('l') ? 'volume' : 'mass',
    amountMilli: Math.round(Number(number) * (isLarge ? 1e6 : 1e3)),
  };
}

function quantityProblems({ fields: { netQuantity }, otherText }: LabelFacts): Outcome[] {
  if (netQuantity.state !== 'present') return [];
  const { kind, amountMilli, text }: NetQuantity = netQuantity.value;
  const other = [...withPlainDigits(otherText).matchAll(NET)].find(([, number = '', unit = '']) => {
    const found = amountOf(number, unit);
    // A weight beside a volume says something more, and nothing else.
    return found.kind === kind && found.amountMilli !== amountMilli;
  });
  if (!other) return [];
  const message = 'Another net quantity is on the pack. Only one can be right.';
  return [
    at('netQuantity', netQuantity, {
      verdict: 'review',
      message,
      expected: text,
      actual: other[0],
    }),
  ];
}

const INDIA =
  /(?<!\p{L})(?:made|manufactured|product|assembled|origin)\W{0,3}(?:in|of|is)?\W{0,3}india(?!\p{L})/iu;
const ABROAD =
  /(?<!\p{L})(?:made|manufactured|product|assembled|origin)\W{0,3}(?:in|of|is)?\W{0,3}(?:the )?(?:p\.?r\.?c|china|hong kong|taiwan|japan|korea|thailand|vietnam|malaysia|indonesia|singapore|philippines|bangladesh|sri lanka|nepal|bhutan|pakistan|u\.?a\.?e|turkey|türkiye|germany|france|italy|spain|poland|netherlands|belgium|switzerland|austria|sweden|denmark|ireland|u\.?k|united kingdom|england|scotland|u\.?s\.?a?|united states|canada|mexico|brazil|australia|new zealand|egypt|south africa)(?!\p{L})/iu;

function originProblems({ product, fields, otherText }: LabelFacts): Outcome[] {
  const { countryOfOrigin } = fields;
  if (product.imported) {
    const country = countryOfOrigin.state === 'present' ? countryOfOrigin.value.text : '';
    const words = /^\W*india\W*$/i.test(country) ? country : INDIA.exec(otherText)?.[0];
    const message =
      'The product is imported, but the pack says it is from India. Check which is true.';
    return words
      ? [at('countryOfOrigin', countryOfOrigin, { verdict: 'review', message, actual: words })]
      : [];
  }
  const words = ABROAD.exec(otherText)?.[0];
  const message =
    'The pack names another country, but you did not say that it is imported. An import also needs its importer and country of origin.';
  return words ? [{ verdict: 'review', message, actual: words }] : [];
}

const TAX = '(?:all\\s+|local\\s+|other\\s+)?(?:tax(?:es)?|gst|vat)';
const TAXES_EXTRA = new RegExp(
  `(?<!\\p{L})(?:${TAX}\\s+(?:as applicable\\s+|are\\s+|is\\s+)?extra|(?:plus|excluding|exclusive of|excl\\.?(?:\\s+of)?|not including)\\s+${TAX})(?!\\p{L})|\\+\\s*${TAX}(?!\\p{L})`,
  'iu',
);
const AMOUNT = '\\d+(?:\\.\\d+)?\\s?(?:%|kg|g|gm|gms|ml|l|pcs|pieces|n)';
/** "20% extra" alone or about the quantity. "20% extra shine" and "extra 10% off" are not. */
const EXTRA = new RegExp(
  `(?<![\\p{L}\\d.])(?:${AMOUNT}\\s+(?:extra|free)(?!\\s+(?!free|qty|quantity|volume|weight|product|inside)\\p{L})|(?:extra|free)\\s+${AMOUNT}(?!\\p{L}|\\s+(?:off|discount|cash)))`,
  'iu',
);

function claims({ source, fields, otherText }: LabelFacts): Outcome[] {
  const { netQuantity } = fields;
  const texts = [
    ...(netQuantity.state === 'present' ? [netQuantity.value.text] : []),
    ...otherText.split('\n'),
  ];
  const find = (words: RegExp) => texts.map((text) => words.exec(text)?.[0]).find(Boolean);
  const [taxes, extra] = [find(TAXES_EXTRA), find(EXTRA)];
  return [
    ...(taxes
      ? [
          {
            // In a photo, a word such as "not" may have been missed.
            verdict: source === 'artwork' ? ('fail' as const) : ('review' as const),
            message: `The pack says “${taxes}”. The MRP must already include all taxes.`,
          },
        ]
      : []),
    ...(extra
      ? [
          {
            verdict: 'review' as const,
            message: `Check “${extra}”. The net quantity must already include it, and nothing may make the quantity look larger than it is.`,
          },
        ]
      : []),
  ];
}

const orPass = (problems: Outcome[], message: string): Outcome[] =>
  problems.length > 0 ? problems : [{ verdict: 'pass', message }];

/** What is there may still mislead: details that cannot all be true, and claims that they do not bear. */
export const contradictionRules: Rule[] = [
  {
    id: 'LG-22',
    title: 'Details that contradict each other',
    clause: 'Rule 6(1) and 18(2-A)',
    effectiveFrom: V1_START,
    check: (facts) =>
      orPass(
        [lastDateProblems, priceProblems, quantityProblems, originProblems].flatMap((find) =>
          find(facts),
        ),
        'No two details were found that contradict each other.',
      ),
  },
  {
    id: 'LG-23',
    title: 'Misleading claims',
    clause: 'Rule 6(1)(e) and 12(6)',
    effectiveFrom: V1_START,
    check: (facts) =>
      orPass(claims(facts), 'No claim was found that taxes or free goods come on top.'),
  },
];
