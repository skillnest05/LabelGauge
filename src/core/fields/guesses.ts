import type { FieldName, LabelFields, NetQuantity, Party, UnitPrice } from '../rules/types';
import type { Suggestion } from './find';
import { readParty } from './party';
import { below, flowOf, joinFlows, partsOf, printed, type Flow, type Row } from './layout';
import {
  EMAIL,
  readAmount,
  readDate,
  readMoney,
  readPhone,
  readUnitPrice,
  type Read,
} from './values';

/**
 * Details that no caption names. Packs often say "MRP: see below" and stamp the price somewhere
 * else. All of these are guesses, so the user must confirm them.
 */

type Guess<K extends FieldName> = Suggestion<
  Extract<LabelFields[K], { state: 'present' }>['value']
>;

const guess = <T>(flow: Flow, { value, start, end }: Read<T>): Suggestion<T> => ({
  value,
  parts: partsOf(flow, start, end),
  isGuess: true,
});

/** Up to four words with a capital letter before "Ltd." or a similar word. */
const COMPANY =
  /(?:(?!(?:BY|By|IN|In|OF|Of|THE|The|SEE|See|UNIT|Unit)\s)(?<![\p{L}\d])\p{Lu}[\p{L}.&'-]*\s+){1,4}(?:[Ll][Tt][Dd]|[Ll]imited|LIMITED|LLP)(?!\p{L})/u;

/** A company name with a full address, for when the caption before it could not be read. */
export function guessMaker(rows: Row[]): Guess<'maker'>[] {
  return rows.flatMap((row) => {
    const company = COMPANY.exec(row.plain.text);
    if (!company || row.captions.some(({ start }) => start < company.index)) return [];
    const lines = [row];
    for (let next = below(row, rows); next && lines.length < 4; next = below(next, rows)) {
      lines.push(next);
    }
    const flow = joinFlows(...lines.map((line, i) => flowOf(line, i === 0 ? company.index : 0)));
    const party = readParty(flow, 0);
    if (!party?.hasPin || party.address === '') return [];
    const { name, address, end } = party;
    return [guess(flow, { value: { name, address }, start: 0, end })];
  });
}

/** A line that says only "500 g", or "625 ml (385 g)". */
export function guessQuantity(rows: Row[]): Guess<'netQuantity'>[] {
  return rows.flatMap((row) => {
    const amount = readAmount(row.plain.text);
    const isWholeLine =
      amount?.start === 0 && /^\s*(?:\(.*)?$/.test(row.plain.text.slice(amount.end));
    if (!isWholeLine || amount.value.kind === 'count') return [];
    const flow = flowOf(row, 0);
    const text = printed(flow, 0, flow.text.length);
    return [guess(flow, { ...amount, value: { ...amount.value, text } })];
  });
}

/** A price per unit, such as "₹0.50/ml". */
export function guessUnitPrice(rows: Row[]): Guess<'unitPrice'>[] {
  return rows.flatMap((row) => {
    const { text } = row.plain;
    const price =
      readUnitPrice(text, true) ??
      (/(?<![\d.])\d+\.\d{2}\s*\//.test(text) ? readUnitPrice(text) : undefined);
    return price ? [guess(flowOf(row, 0), price)] : [];
  });
}

const IS_OFFER = /(?<!\p{L})(?:save|off|free|worth|offer|cash ?back|combo)(?!\p{L})/iu;

/** Thousandths of the base unit (g, ml, cm or piece) in the units that a price can be for. */
const MILLI = { g: 1e3, kg: 1e6, ml: 1e3, L: 1e6, cm: 1e3, m: 1e5, piece: 1e3, other: 0 };

/** What the pack should cost in paise, from its price per unit and its quantity. */
export function expectedPrices(
  unitPrices: Suggestion<UnitPrice>[],
  quantities: Suggestion<NetQuantity>[],
): number[] {
  return unitPrices.flatMap(({ value: { paise, per } }) =>
    MILLI[per] === 0 ? [] : quantities.map(({ value }) => (paise * value.amountMilli) / MILLI[per]),
  );
}

/** A price per unit is rounded, so the price of the pack does not have to fit exactly. */
export const fits = (paise: number, expected: number[]) =>
  expected.some((price) => Math.abs(price - paise) <= paise * 0.01);

/** A price on a line without captions, such as "₹520/-" or a stamped "225.00". */
export function guessPrice(
  rows: Row[],
  saysInclusiveOfAllTaxes: boolean,
  expected: number[],
): Guess<'mrp'>[] {
  return rows
    .flatMap((row) => {
      const { text } = row.plain;
      if (row.captions.length > 0 || IS_OFFER.test(text)) return [];
      const price = readMoney(text) ?? loneNumber(text, expected);
      if (!price) return [];
      const value = { ...price.value, saysInclusiveOfAllTaxes };
      return [guess(flowOf(row, 0), { ...price, value })];
    })
    .sort((a, b) => +fits(b.value.paise, expected) - +fits(a.value.paise, expected));
}

/** "350" alone can be anything, unless it is what 200 ml at ₹1.75 per ml costs. */
function loneNumber(text: string, expected: number[]): Read<{ paise: number }> | undefined {
  const number = /^\s*(\d{2,5})\s*$/.exec(text)?.[1];
  const paise = Number(number) * 100;
  return number !== undefined && fits(paise, expected)
    ? { value: { paise }, start: 0, end: text.length }
    : undefined;
}

/** A date that is not part of a licence number or a code. */
const LONE_DATE = /(?<![^\s:,(#*@])(?:\d{1,2}[/.-])?\d{1,2}\s?[/-]\s?(?:20)?\d{2}(?![^\s:,)(])/g;

/** Stamped dates. The earliest is the date of making, and the other is the last date of use. */
export function guessDate(rows: Row[]): Guess<'madeOn'>[] {
  return (
    rows
      // The middle of "1800-10-22-221" looks like a date.
      .filter(({ captions, plain }) => captions.length === 0 && !readPhone(plain.text))
      .flatMap((row) =>
        [...row.plain.text.matchAll(LONE_DATE)].flatMap((match) => {
          const date = readDate(match[0]);
          if (!date || date.value.month < 1 || date.value.month > 12) return [];
          const [start, end] = [match.index, match.index + match[0].length];
          return [guess(flowOf(row, 0), { value: date.value, start, end })];
        }),
      )
      .sort((a, b) => a.value.year - b.value.year || a.value.month - b.value.month)
      .slice(0, 1)
  );
}

/** The reader of a photo often misses the last full stop of an email address. */
const EMAIL_WITH_GAP = /[^\s@,;:|()]+@[a-z\d-]+ (?=(?:com|in|co\.in|org|net)(?![a-z\d]))[a-z.]+/i;

/** An email address or phone number, with the other one if it is close by. */
export function guessContact(rows: Row[]): Guess<'consumerCare'>[] {
  const contacts = rows.flatMap((row) => {
    const { text } = row.plain;
    const email = EMAIL.exec(text) ?? EMAIL_WITH_GAP.exec(text);
    const phone =
      /(?:tel|ph|phone|call|toll|mob|care|contact)(?!\p{L})|(?<!\d)1800(?!\d{7})|\+91|(?<!\d)91[\s-]?[6-9]\d{9}(?!\d)/iu.test(
        text,
      )
        ? readPhone(text)
        : undefined;
    return email || phone ? [{ row, email: email?.[0], phone: phone?.value }] : [];
  });
  const first = contacts.find(({ email }) => email) ?? contacts[0];
  if (!first) return [];
  const isNear = ({ row }: { row: Row }) =>
    row.group === first.row.group &&
    Math.abs(row.baseline - first.row.baseline) < first.row.size * 7 &&
    Math.abs(row.left - first.row.left) < first.row.size * 20;
  const near = contacts.filter(isNear);
  const phone = first.phone ?? near.find((contact) => contact.phone)?.phone ?? '';
  const flow = joinFlows(
    ...near
      .filter((contact) => contact === first || contact.phone === phone)
      .map(({ row }) => flowOf(row, 0)),
  );
  const value = { name: '', address: '', phone, email: (first.email ?? '').replace(' ', '.') };
  return [guess(flow, { value, start: 0, end: flow.text.length })];
}

/** What people buy in packs. A line that ends with one of these is likely to be the product. */
const GOODS =
  'soaps?|(?:bathing|beauty|cleansing|detergent) bars?|shampoo|conditioner|oils?|creams?|lotion|' +
  'moisturi[sz]er|(?:face|body|hand|dish) ?wash|toothpaste|talc|powder|balm|serum|gel|sunscreen|' +
  'deodorant|perfume|detergent|cleaner|disinfectant|sanitary (?:pads?|napkins?)|diapers?|tissues|' +
  'napkins|towels?|wipes|candles?|incense sticks|agarbatti|biscuits?|cookies|namkeen|chips|snacks?|' +
  'noodles|pasta|atta|flour|rice|dal|sugar|salt|tea|coffee|honey|jam|pickle|ketchup|sauce|ghee|' +
  'butter|juice|masala|spices|chocolates?|candy|bulbs?|batter(?:y|ies)|cable|charger|bottles?|' +
  'notebooks?|pens?|pencils?|toys?|socks|brush(?:es)?|razors?|masks?|gloves|repellent';
const ENDS_WITH_GOODS = new RegExp(String.raw`(?:^|\s|\p{L}(?=oil))(?:${GOODS})[\s.]*$`, 'iu');

/** A short line such as "Almond Hair Oil", or "Bathing bar" before "Made in India". */
export function guessGoods(rows: Row[]): Guess<'commonName'>[] {
  return rows
    .flatMap((row) => {
      const words = row.plain.text.slice(0, row.captions[0]?.start);
      const end = words.trimEnd().replace(/\.$/, '').length;
      const isShort = words.trim().split(/\s+/).length <= 6 && !/[,;:%&\d]|\.\s*\S/.test(words);
      if (!isShort || !ENDS_WITH_GOODS.test(words)) return [];
      const flow = flowOf(row, 0);
      const suggestion = guess(flow, { value: { text: printed(flow, 0, end) }, start: 0, end });
      // One short word, such as "oil", is more often part of a picture.
      const isName = end > 5;
      const isRepeated = isElsewhere(words.slice(0, end), row, rows);
      return [{ suggestion, isRepeated, size: isName ? row.size : 0 }];
    })
    .sort((a, b) => +b.isRepeated - +a.isRepeated || b.size - a.size)
    .map(({ suggestion }) => suggestion);
}

/** Whether another line has the last two words as well, as in "Bathing bar" and "Pearl bathing bar". */
function isElsewhere(words: string, row: Row, rows: Row[]): boolean {
  const last = words.toLowerCase().trim().split(/\s+/).slice(-2);
  return (
    last.length === 2 &&
    rows.some((other) => other !== row && other.plain.text.toLowerCase().includes(last.join(' ')))
  );
}

const REPEATED_GOODS = new RegExp(
  String.raw`(?<!\p{L})(?:\p{Lu}[\p{L}'-]*\s+(?:&\s*)?){1,5}(?:${GOODS})(?!\p{L})`,
  'giu',
);

/** A name that ends with a product and is in the text at least twice, however it is spaced. */
export function guessRepeatedGoods(rows: Row[]): Guess<'commonName'>[] {
  const names = new Map<string, { suggestion: Guess<'commonName'>; times: number }>();
  for (const row of rows) {
    for (const { 0: text, index } of row.plain.text.matchAll(REPEATED_GOODS)) {
      const words = text.split(/\s+/);
      // Upper and lower case do not matter above, but a name starts with a capital letter.
      const first = words.findIndex((_, i) =>
        words.slice(i).every((word) => /^[\p{Lu}&]/u.test(word)),
      );
      if (first < 0 || words.length - first < 2) continue;
      const start = index + text.length - words.slice(first).join(' ').length;
      const end = index + text.length;
      const flow = flowOf(row, 0);
      const key = text
        .slice(start - index)
        .replace(/\s/g, '')
        .toLowerCase();
      const known = names.get(key);
      if (known) known.times++;
      else {
        const value = { text: printed(flow, start, end) };
        names.set(key, { suggestion: guess(flow, { value, start, end }), times: 1 });
      }
    }
  }
  return [...names.values()]
    .filter(({ times }) => times > 1)
    .sort((a, b) => b.times - a.times)
    .map(({ suggestion }) => suggestion);
}

const NOT_A_NAME =
  /[%₹@]|\d{6}|(?<!\p{L})(?:save|free|extra|new|offer|rs|worth|buy|taxes|per|tel|phone|pvt|ltd)(?!\p{L})/iu;

/** Without a caption, the product name is usually the largest text after the brand. */
export function guessName(rows: Row[], parties: Suggestion<Party>[]): Guess<'commonName'>[] {
  const candidates = rows
    .filter(({ plain, captions }) => {
      const isWords = (plain.original.match(/[\p{L}\p{M}]/gu)?.length ?? 0) >= 3;
      return isWords && captions.length === 0 && !NOT_A_NAME.test(plain.text);
    })
    .sort((a, b) => b.size - a.size);
  const [largest, second] = candidates;
  if (!largest) return [];

  const firstWord = largest.plain.original.split(/\s/)[0]?.toLowerCase() ?? '';
  const isBrand = parties.some(({ value }) => value.name.toLowerCase().startsWith(firstWord));
  const row = second && (isBrand || second.size > 0.3 * largest.size) ? second : largest;
  const flow = flowOf(row, 0);
  const text = printed(flow, 0, flow.text.length);
  return [{ value: { text }, parts: partsOf(flow, 0, flow.text.length), isGuess: true }];
}
