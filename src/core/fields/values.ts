import type { Mrp, NetQuantity, QuantityKind, QuantityUnit, UnitPrice } from '../rules/types';
import { hindi } from './text';

/** A value read from plain text, and where it is in that text. */
export interface Read<T> {
  value: T;
  start: number;
  end: number;
}

const NUMBER = String.raw`(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?`;
const CURRENCY = String.raw`(?:₹|(?<!\p{L})(?:rs|inr|rupees)(?!\p{L})|` + '`)';

interface Unit {
  words: string;
  kind: QuantityKind;
  unit: QuantityUnit;
  /** How many thousandths of the base unit (g, ml, cm or piece) it holds. */
  milli: number;
}

const UNITS: Unit[] = [
  {
    words: `kgs?|kilograms?|kilos?|${hindi('किलोग्राम', 'किग्रा')}`,
    kind: 'mass',
    unit: 'kg',
    milli: 1e6,
  },
  { words: `gms?|grams?|grammes?|g|${hindi('ग्राम', 'ग्रा')}`, kind: 'mass', unit: 'g', milli: 1e3 },
  {
    words: `ml|millilit(?:re|er)s?|${hindi('मिलीलीटर', 'मिली')}`,
    kind: 'volume',
    unit: 'ml',
    milli: 1e3,
  },
  { words: `l|lt|ltrs?|lit(?:re|er)s?|${hindi('लीटर')}`, kind: 'volume', unit: 'L', milli: 1e6 },
  { words: `cms?|centimet(?:re|er)s?|${hindi('सेमी')}`, kind: 'length', unit: 'cm', milli: 1e3 },
  { words: `m|mtrs?|met(?:re|er)s?|${hindi('मीटर')}`, kind: 'length', unit: 'm', milli: 1e5 },
  {
    words: `numbers?|nos?|n|pieces?|pcs?|units?|u|sets?|pairs?|${hindi('नग', 'पीस')}`,
    kind: 'count',
    unit: 'piece',
    milli: 1e3,
  },
  // Not allowed on a pack, but read so that the count is right and the rules can say so.
  { words: `dozens?|doz|${hindi('दर्जन')}`, kind: 'count', unit: 'other', milli: 12e3 },
  { words: 'gross', kind: 'count', unit: 'other', milli: 144e3 },
];
const UNIT = `(?:${UNITS.map((unit) => unit.words).join('|')})(?![a-z])`;

/** Words that can follow a number without being something you count. */
const NOT_COUNTED =
  /^(?:x|mm|sq|w|watts?|v|volts?|a|hz|months?|years?|days?|hours?|per|and|to|in|for|of|free|extra|off)$/i;

const pattern = (source: string, flags = '') => new RegExp(source, `iu${flags}`);
const toNumber = (text: string) => Number(text.replace(/[, ]/g, ''));

function unitFor(word: string): Unit | undefined {
  return UNITS.find((unit) => pattern(`^(?:${unit.words})$`).test(word));
}

function read<T>(match: RegExpExecArray | null, value: T): Read<T> | undefined {
  return match ? { value, start: match.index, end: match.index + match[0].length } : undefined;
}

type Amount = Pick<NetQuantity, 'kind' | 'amountMilli' | 'unitShown'>;

/** The European sign ℮ after a quantity, as in "250 ml ℮", reads as an e: "250 mle". */
const WITH_E_SIGN = /(?<=\d\s?(?:ml|kg|g|l))\s?[e℮](?![\p{L}\p{N}])/iu;
const ONE_AMOUNT = pattern(`(?<![\\d.,/\\p{L}])(${NUMBER})\\s*(${UNIT})`);
const TOTAL = pattern(`=\\s*(${NUMBER})\\s*(${UNIT})`);
const PACKS_OF = pattern(
  `(?<![\\d.,])(\\d+)\\s*(?:\\p{L}+\\.?\\s*)?[x*]\\s*(${NUMBER})\\s*(${UNIT})`,
);
const OF_PACKS = pattern(
  `(?<![\\d.,])(${NUMBER})\\s*(${UNIT})\\s*[x*]\\s*(\\d+)(?!\\s*(?:mm|${UNIT}))`,
);
const COUNTED = pattern(`(?<![\\d.,/])(\\d+)\\s*(\\p{L}+)`);
const BARE_NUMBER = /^[\s:.-]*(\d+)\s*$/;

/** Reads "500 g", "4 x 125 g = 500 g" or "10 N". `mayCountAnything` also accepts "30 bags". */
export function readAmount(text: string, mayCountAnything = false): Read<Amount> | undefined {
  const amount = (number: number, word: string): Amount | undefined => {
    const unit = unitFor(word);
    return (
      unit && {
        kind: unit.kind,
        amountMilli: Math.round(number * unit.milli),
        unitShown: unit.unit,
      }
    );
  };
  const found = (match: RegExpExecArray | null, number: number, word: string | undefined) => {
    const value = match && word ? amount(number, word) : undefined;
    return value && read(match, value);
  };

  // A space keeps every place in the text the same.
  text = text.replace(WITH_E_SIGN, (sign) => ' '.repeat(sign.length));
  const total = TOTAL.exec(text);
  const packs = PACKS_OF.exec(text);
  const times = OF_PACKS.exec(text);
  const one = ONE_AMOUNT.exec(text);
  const calculated =
    found(total, toNumber(total?.[1] ?? ''), total?.[2]) ??
    found(packs, toNumber(packs?.[1] ?? '') * toNumber(packs?.[2] ?? ''), packs?.[3]) ??
    found(times, toNumber(times?.[1] ?? '') * toNumber(times?.[3] ?? ''), times?.[2]);
  // "500 g (4 x 125 g)" gives the total first.
  const plain = found(one, toNumber(one?.[1] ?? ''), one?.[2]);
  if (calculated && (!plain || total || calculated.start <= plain.start)) return calculated;
  if (plain) return plain;
  if (!mayCountAnything) return undefined;

  const counted = COUNTED.exec(text);
  if (counted && !NOT_COUNTED.test(counted[2] ?? '')) {
    const value = {
      kind: 'count',
      amountMilli: Number(counted[1]) * 1000,
      unitShown: 'piece',
    } as const;
    return read(counted, value);
  }
  const bare = BARE_NUMBER.exec(text);
  return read(bare, { kind: 'count', amountMilli: Number(bare?.[1]) * 1000, unitShown: 'other' });
}

/** Not the start of "02/30", a date after a sign that looks like "₹". */
const NOT_A_DATE = '(?!/\\d{2}(?!\\d|\\s*\\p{L}))';
/** "2 499", with a space for the comma. Not "50 500 g" or "50 400 001", which are two numbers. */
const SPACED = `[1-9]\\d{0,2} \\d{3}(?:\\.\\d+)?(?![\\d,]|\\.\\d|/(?!-)| ?\\d|\\s*${UNIT})`;
/** Whether the price could also be two numbers, so that the user has to look. */
export const isSpacedPrice = (text: string) => pattern(`${CURRENCY}[\\s:.)-]*${SPACED}`).test(text);
const MONEY = pattern(
  `${CURRENCY}[\\s:.)-]*(${SPACED}|${NUMBER})(?![\\d%])${NOT_A_DATE}(?:\\s*/-)?`,
  'g',
);
const PLAIN_MONEY = `(?<![\\d./\\p{L}-]|\\d,)(${NUMBER})(?![\\d%/]|\\s*(?:(?!incl)\\p{L}|%))(?:\\s*/-)?`;
const ONE_PLAIN_MONEY = pattern(PLAIN_MONEY);
const ALL_PLAIN_MONEY = pattern(PLAIN_MONEY, 'g');
const PLAIN_MONEY_WITH_DASH = pattern(`(?<![\\d.,/\\p{L}-])(${NUMBER})\\s*/-`);
/** "10.00 for 1 U" is a price per piece. */
const PER_SOURCE = `(?:(?<!\\p{L})(?:per|for(?=\\s*\\d))|/|${hindi('प्रति')})\\s*(\\d+(?:\\.\\d+)?)?\\s*(${UNIT})`;
const PER = pattern(PER_SOURCE);
const ALL_PER = pattern(PER_SOURCE, 'g');

const toPaise = (text: string) => Math.round(toNumber(text) * 100);

/** "325.00/(0.72/g)" gives the price first, and then the price per gram. */
const MONEY_BEFORE_UNIT_PRICE = pattern(
  `^[^\\p{L}\\p{N}]{0,3}(\\d+\\.\\d{2})(?=\\s*[/(]{1,2}\\s*${CURRENCY}?[\\s.]*\\d+(?:\\.\\d+)?\\s*(?:/|per|\\)))`,
);
const STAMPED_MONEY = /^[^\p{L}\p{N}]{0,3}(\d+\.\d{2})[^\p{L}\p{N}%]*$/u;

/** A price with a currency sign, one like "520/-", or a line that says only "225.00". */
export function readMoney(text: string): Read<Pick<Mrp, 'paise'>> | undefined {
  const first = MONEY_BEFORE_UNIT_PRICE.exec(text);
  if (first) return read(first, { paise: toPaise(first[1] as string) });
  if (text.search(MONEY) >= 0) return readPrice(text);
  const stamped = STAMPED_MONEY.exec(text) ?? PLAIN_MONEY_WITH_DASH.exec(text);
  return read(stamped, { paise: toPaise(stamped?.[1] ?? '') });
}

/** "40.00/2 UNITS" is the price of a pack of two, but "50/10 g" is a price per unit. */
function isForPack(text: string): boolean {
  const per = PER.exec(text);
  return Number(per?.[1]) > 1 && unitFor(per?.[2] ?? '')?.unit === 'piece';
}

/** "36/-" that was read as "367-". */
const UNCLEAR_DASH = /(?<![\d.,])([1-9]\d*)[71]-\s*$/;
const PER_PIECE = pattern(
  `^\\s*(?:(?<!\\p{L})per|/)\\s*1?\\s*(?:pieces?|pcs?|units?|sets?|pairs?|u|n)(?![a-z])`,
);

/** Whether the text after MRP is a price for one piece, or one whose last digit may be a stroke. */
export const isUnclearPrice = (text: string) =>
  UNCLEAR_DASH.test(text) ||
  [...text.matchAll(MONEY)].some(({ 0: money, index }) =>
    PER_PIECE.test(text.slice(index + money.length)),
  );

/** The price in the text, leaving out prices per gram and so on. */
export function readPrice(
  written: string,
  isCaptioned = false,
): Read<Pick<Mrp, 'paise'>> | undefined {
  // The dash in "MRP:-149/-" belongs to the colon, and "135; @USP 0.54/ml" goes on with another price.
  const text = written
    .replace(/^(\s*:\s*)-/, '$1 ')
    .replace(/(?<=\d[^\p{L}\d]*)(?<!\p{L})u\.?s\.?p.*$/isu, '');
  const unclear = isCaptioned ? UNCLEAR_DASH.exec(text) : null;
  if (unclear) return read(unclear, { paise: toPaise(unclear[1] as string) });
  for (const match of text.matchAll(MONEY)) {
    const after = text.slice(match.index + match[0].length);
    const isPerUnit = PER.exec(after)?.index === after.length - after.trimStart().length;
    const isForOne = isCaptioned && PER_PIECE.test(after);
    if (!isPerUnit || isForPack(after) || isForOne)
      return read(match, { paise: toPaise(match[1] as string) });
  }
  if (PER.test(text) && !isForPack(text)) return undefined;
  const plain = PLAIN_MONEY_WITH_DASH.exec(text) ?? ONE_PLAIN_MONEY.exec(text);
  // "05126" is a code, or the date 05/26.
  if (/^0\d/.test(plain?.[1] ?? '')) return undefined;
  return read(plain, { paise: toPaise(plain?.[1] ?? '') });
}

/** Reads "₹0.25 per g", "0.25/g" or "Price per 100 g: Rs 50". */
export function readUnitPrice(written: string, needsCurrency = false): Read<UnitPrice> | undefined {
  const text = written
    // "313/-1.79/ml" is a price and a price per unit.
    .replace(/\/-(?=\d)/g, '  ')
    // In a photo, the end of "ml" and the sign for rupees are easily misread.
    .replace(/(?<=\/\s*m)[i1|](?![a-z\d])/i, 'l')
    .replace(/(?<!\p{L})usp[^\d\s]{0,4}(?=\d)/iu, (caption) => ' '.repeat(caption.length));
  const per = PER.exec(text);
  if (!per) return undefined;
  const perEnd = per.index + per[0].length;
  // The caption may say "per g" as well as the value, as in "Unit price per g: 0.75/g".
  const rest = text.replace(ALL_PER, (words) => ' '.repeat(words.length));
  // "MRP ₹50.00  ₹0.50/ml": the price per unit is the one just before "per".
  const nearest = (prices: RegExpExecArray[]) =>
    prices.findLast((price) => price.index < per.index) ?? prices[0];
  const money =
    nearest([...rest.matchAll(MONEY)]) ??
    (needsCurrency ? undefined : nearest([...rest.matchAll(ALL_PLAIN_MONEY)]));
  if (!money) return undefined;
  const isOne = per[1] === undefined || Number(per[1]) === 1;
  const unit = isOne ? unitFor(per[2] as string)?.unit : undefined;
  return {
    value: { paise: toPaise(money[1] as string), per: unit ?? 'other' },
    start: Math.min(per.index, money.index),
    end: Math.max(perEnd, money.index + money[0].length),
  };
}

const MONTHS = [
  ['jan(?:uary)?', 'जनवरी'],
  ['feb(?:ruary)?', 'फरवरी'],
  ['mar(?:ch)?', 'मार्च'],
  ['apr(?:il)?', 'अप्रैल'],
  ['may', 'मई'],
  ['june?', 'जून'],
  ['july?', 'जुलाई'],
  ['aug(?:ust)?', 'अगस्त'],
  ['sept?(?:ember)?', 'सितंबर', 'सितम्बर'],
  ['oct(?:ober)?', 'अक्टूबर', 'अक्तूबर'],
  ['nov(?:ember)?', 'नवंबर', 'नवम्बर'],
  ['dec(?:ember)?', 'दिसंबर', 'दिसम्बर'],
].map(([english, ...words]) => `(?:${english}|${hindi(...words)})`);

const NAMED_MONTH = pattern(
  `(?<![a-z])(?:\\d{1,2}(?:st|nd|rd|th)?[\\s./-]*)?(${MONTHS.join('|')})(?![a-z])[\\s.,/'-]*(\\d{4}|\\d{2})(?!\\d)`,
);
/** A date with the name of a month that cannot be part of a sentence, such as "You may 2 ...". */
export const STAMPED_MONTH = pattern(
  `(?<![\\p{L}\\d])\\d{1,2}[\\s./:-]*(?:${MONTHS.join('|')})[\\s.,/'-]*(?:\\d{4}|\\d{2})(?!\\d)|` +
    `(?<!\\p{L})(?:${MONTHS.join('|')})[\\s.,/'-]*20\\d{2}(?!\\d)|` +
    `^(?:${MONTHS.join('|')})[\\s.,/'-]*\\d{2}(?=\\s|$)`,
  'g',
);
const FULL_DATE = /(?<!\d)\d{1,2}[./-](\d{1,2})[./-](\d{4}|\d{2})(?!\d)/;
const YEAR_FIRST = /(?<!\d)(20\d\d)[./-](\d{1,2})(?!\d)/;
/** Not "9.57 g", which is an amount. */
const MONTH_YEAR =
  /(?<!\d)(?!\d+\.\d+\s*(?:mc?g|k?g|ml|k?cal|kj|%)(?![a-z]))(\d{1,2})\s*[./\s-]\s*(20\d\d|\d{2})(?!\d)/i;

/** Reads the month and year of a date such as "11/2026", "NOV 26", "21-06-2026" or "2026-06". */
export function readDate(text: string): Read<{ month: number; year: number }> | undefined {
  const date = (match: RegExpExecArray | null, month: number, year: string | undefined) => {
    const fullYear = Number(year) < 100 ? 2000 + Number(year) : Number(year);
    return read(match, { month, year: fullYear });
  };
  const named = NAMED_MONTH.exec(text);
  const month = MONTHS.findIndex((name) => pattern(`^${name}$`).test(named?.[1] ?? '')) + 1;
  const full = FULL_DATE.exec(text);
  const yearFirst = YEAR_FIRST.exec(text);
  const short = MONTH_YEAR.exec(text);
  const isRealMonth = Number(short?.[1]) <= 12 || short?.[2]?.length === 4;
  // A year or month that cannot be is something else, or was misread.
  const isPossible = ({ value }: Read<{ month: number; year: number }>) =>
    value.month >= 1 && value.year >= 2000 && value.year < 2060;
  return [
    date(named, month, named?.[2]),
    date(full, Number(full?.[1]), full?.[2]),
    date(yearFirst, Number(yearFirst?.[2]), yearFirst?.[1]),
    isRealMonth ? date(short, Number(short?.[1]), short?.[2]) : undefined,
  ]
    .filter((item) => item !== undefined)
    .filter(isPossible)
    .sort((a, b) => a.start - b.start)[0];
}

const TAXES = pattern(
  `incl(?:usive|uding|[.,]{1,2})?\\s*(?:of)?\\s*(?:all)?\\s*tax(?:es)?|${hindi('सभी करों सहित')}`,
);
/** Whether the text says the price includes all taxes. */
export const saysInclusiveOfTaxes = (text: string) => TAXES.test(text);

/** Six digits, together or as 3 + 3. */
export const PIN_CODE = /(?<!\d|\d[ -])[1-9]\d{2} ?\d{3}(?!\d|[ -]\d)/;
const EMAIL = /[^\s@,;:|()]+@[^\s@,;:|()]+\.[a-z]{2,}/i;
/** With spaces, as in "E-mail : customer.service @ tarana.example". */
const SPACED_EMAIL =
  /(?<=mail\s*(?:id\s*)?[:-]\s*)[^\s@,;:|()]+ ?@ ?(?!www)[^\s@,;:|()]+\.[a-z]{2,}/i;
/** The end of a phone number or of a State, as in "97699 94900care@" and "560034,KA.care@". */
const GLUED = /^(?:\d{4,}(?=[a-z])|\p{Lu}{2}\.(?=\p{Ll}))/u;

export function readEmail(text: string): Read<string> | undefined {
  const match = EMAIL.exec(text) ?? SPACED_EMAIL.exec(text);
  if (!match) return undefined;
  const lead = /[\d,)]\s*$/.test(text.slice(0, match.index)) ? GLUED.exec(match[0]) : null;
  const start = match.index + (lead?.[0].length ?? 0);
  const end = match.index + match[0].length;
  return { value: text.slice(start, end).replace(/ /g, ''), start, end };
}
const PHONE_AFTER_WORD =
  /(?:phone|ph|tel(?:ephone)?|toll\s*free|call|mob(?:ile)?|cell|contact(?:\s*no)?|helpline|no|number)\b[^\d+\n@]{0,20}(\+?\d[\d\s()-]{6,}\d)/i;
const PHONE = /(?<![\d-])(\+?\d[\d ()-]{6,}\d)(?!\d)/g;

export function readPhone(text: string): Read<string> | undefined {
  const labelled = PHONE_AFTER_WORD.exec(text);
  const matches = [...(labelled ? [labelled] : []), ...text.matchAll(PHONE)];
  for (const match of matches) {
    const number = (match[1] as string).trim();
    const digits = number.replace(/\D/g, '').length;
    const start = match.index + match[0].lastIndexOf(number);
    const most = /^00/.test(number) ? 15 : 13;
    if (digits >= 8 && digits <= most) return { value: number, start, end: start + number.length };
  }
  return undefined;
}
