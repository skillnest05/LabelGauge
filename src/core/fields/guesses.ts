import type {
  ConsumerCare,
  FieldName,
  LabelFields,
  NetQuantity,
  Party,
  UnitPrice,
} from '../rules/types';
import type { Suggestion } from './find';
import { readReference } from './contact';
import { readParty } from './party';
import {
  below,
  centredBelow,
  flowOf,
  joinFlows,
  partsOf,
  printed,
  rightOf,
  type Flow,
  type Row,
} from './layout';
import {
  readAmount,
  readDate,
  readEmail,
  readMoney,
  readPhone,
  readUnitPrice,
  STAMPED_MONTH,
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
    // The name of a seller can go on in the next line.
    const above = rows.find((other) => below(other, rows) === row);
    if (above && /(?<!\p{L})by\W.*[^.,]$/iu.test(above.plain.text)) return [];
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

const LONE_NUMBER = /^\W*\d+(?:\.\d+)?\s*(?:k?cal|kj|mc?g|k?g|ml|%)?\W*$/i;

/** Whether a number stands in a column of numbers, as in a table of nutrition. */
function isInTable(row: Row, rows: Row[]): boolean {
  const inColumn = rows.filter(
    (other) =>
      other.group === row.group &&
      Math.abs(other.left - row.left) < row.size * 2 &&
      Math.abs(other.baseline - row.baseline) < row.size * 15 &&
      LONE_NUMBER.test(other.plain.text),
  );
  // A stamp has a price, a quantity and a batch number, but hardly ever more.
  return inColumn.length >= 5;
}

/** "12M" in the sign of an open jar: how many months it keeps once opened. */
const OPEN_JAR = /^\W*(?:[369]|12|18|24|30|36)\s?M\W*$/;

/** A line that says only "500 g", or "625 ml (385 g)". */
export function guessQuantity(rows: Row[]): Guess<'netQuantity'>[] {
  return rows.flatMap((row) => {
    const amount = readAmount(row.plain.text);
    if (OPEN_JAR.test(row.plain.text)) return [];
    // A colon is left over from a caption that could not be read.
    const isWholeLine =
      amount &&
      /^\s*:?\s*$/.test(row.plain.text.slice(0, amount.start)) &&
      /^\s*(?:[e℮]|\(.*|\+.*(?:extra|free)\W*|net(?!\p{L}).*)?$/iu.test(
        row.plain.text.slice(amount.end),
      );
    if (
      !isWholeLine ||
      amount.value.kind === 'count' ||
      amount.value.amountMilli < 500 ||
      isInTable(row, rows)
    )
      return [];
    const flow = flowOf(row, 0);
    const text = printed(flow, 0, flow.text.length);
    return [guess(flow, { ...amount, value: { ...amount.value, text } })];
  });
}

/** A price per unit, such as "₹0.50/ml". */
export function guessUnitPrice(rows: Row[]): Guess<'unitPrice'>[] {
  return rows.flatMap((row) => {
    // What is paid for empty packs. The words can be on the line above.
    const above = rows.find((other) => below(other, rows) === row);
    if ([row, above].some((line) => /buy\s*back/i.test(line?.plain.text ?? ''))) return [];
    // Printers that stamp with dots draw a "g" much like a 9.
    const text = row.plain.text.replace(/(\d\.\d{2}\s*\/\s*)9(?![\d.])/, '$1g');
    const stamped = /(?<![\d.])\d+\.\d{2}\s*(?:\/|per\s)/i.test(text)
      ? readUnitPrice(text)
      : undefined;
    // "5.20 per 100 g" without a currency is more likely to be about nutrition.
    const price =
      readUnitPrice(text, true) ?? (stamped?.value.per === 'other' ? undefined : stamped);
    return price ? [guess(flowOf(row, 0), price)] : [];
  });
}

const IS_OFFER = /(?<!\p{L})(?:save|off|free|worth|offer|cash ?back|combo)(?!\p{L})/iu;

const HAS_CURRENCY = /^\W*(?:₹|(?:rs|inr)(?!\p{L}))/iu;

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

/** A number with two decimals, as prices are stamped, or a whole number that taxes are named after. */
const STAMPED_NUMBER =
  /(?:(?<!\d|\d[.,/-])|(?<=\d\.\d{2}[.,/-]))(\d{1,5}\.\d{2})(?![\d%])(?!\s*(?:mc?g|k?g|ml|cm|mm)(?!\p{L}))/giu;
const WITH_TAXES = /(?<![\d.,])(\d{1,5}(?:\.\d{2})?)(?:\s*\/-)?\s*\(?\s*incl/giu;

/**
 * Finds a price and a price per unit that fit the quantity, such as 295.00 and 0.59 on a pack of
 * 500 ml. Stamps often stand far from their captions or run together with other codes.
 */
export function guessPricePair(
  rows: Row[],
  quantities: Suggestion<NetQuantity>[],
  saysInclusiveOfAllTaxes: boolean,
): { mrp: Guess<'mrp'>[]; unitPrice: Guess<'unitPrice'>[] } {
  const numbers = rows.flatMap((row) =>
    isInTable(row, rows)
      ? []
      : [STAMPED_NUMBER, WITH_TAXES].flatMap((numbers) =>
          [...row.plain.text.matchAll(numbers)].flatMap((match) => {
            const text = match[1] as string;
            const at = { row, start: match.index, end: match.index + text.length };
            const paise = Math.round(Number(text) * 100);
            // The sign for rupees is sometimes read as the digit 2.
            const isDoubtful = /^2\d+\./.test(text);
            const whole = { ...at, paise };
            return isDoubtful
              ? [
                  whole,
                  { ...at, start: at.start + 1, paise: Math.round(Number(text.slice(1)) * 100) },
                ]
              : [whole];
          }),
        ),
  );
  const [quantity] = quantities;
  const per = quantity && PRICED_PER[quantity.value.kind];
  const none = { mrp: [], unitPrice: [] };
  // On a pack of one, both prices are the same, which proves nothing.
  if (!per || quantity.value.amountMilli <= MILLI[per] * 2) return none;
  const units = quantity.value.amountMilli / MILLI[per];
  const pairs = numbers.flatMap((unit) =>
    numbers
      // The price per unit is rounded to a paisa.
      .filter(({ paise }) => paise >= 500 && Math.abs(unit.paise * units - paise) <= units * 0.5)
      .map((price) => ({ price, unit })),
  );
  const [pair] = pairs;
  const isOneAnswer = pairs.every(
    ({ price, unit }) => price.paise === pair?.price.paise && unit.paise === pair.unit.paise,
  );
  if (!pair || !isOneAnswer) return none;
  const place = <T>({ row, start, end }: (typeof numbers)[number], value: T) =>
    guess(flowOf(row, 0), { value, start, end });
  return {
    mrp: [place(pair.price, { paise: pair.price.paise, saysInclusiveOfAllTaxes })],
    unitPrice: [place(pair.unit, { paise: pair.unit.paise, per })],
  };
}

/** The unit of the price per unit, for packs up to 1 kg, 1 litre or 1 metre. */
const PRICED_PER = { mass: 'g', volume: 'ml', length: 'cm', count: 'piece' } as const;

/** "149 (Inclusive of all taxes)" or a stamped "675.00, KT0317". */
const PRICE_BEFORE_WORDS =
  /^\W*(\d{1,5}(?:\.\d{2})?)(?:\s*\/-)?\s*\(?\s*incl|^\W*(\d{1,5}\.\d{2})\s*[,;]\s*\p{Lu}{1,3}\d/iu;

function priceBeforeWords(text: string): Read<{ paise: number }> | undefined {
  const match = PRICE_BEFORE_WORDS.exec(text);
  const number = match?.[1] ?? match?.[2];
  return match && number !== undefined
    ? { value: { paise: Math.round(Number(number) * 100) }, start: 0, end: match[0].length }
    : undefined;
}

/** A price on a line without captions, such as "₹520/-" or a stamped "225.00". */
export function guessPrice(
  rows: Row[],
  saysInclusiveOfAllTaxes: boolean,
  expected: number[],
): Guess<'mrp'>[] {
  return rows
    .flatMap((row) => {
      if (IS_OFFER.test(row.plain.text) || isInTable(row, rows)) return [];
      // In "Rs. 275; USP Rs. 2.50/g", the price comes before the caption of something else.
      const [caption] = row.captions;
      const text = row.plain.text.slice(0, caption?.start);
      const price = caption
        ? HAS_CURRENCY.test(text) && readMoney(text)
        : (readMoney(text) ?? priceBeforeWords(text) ?? loneNumber(text, expected));
      if (!price) return [];
      const value = { ...price.value, saysInclusiveOfAllTaxes };
      return [guess(flowOf(row, 0, caption?.start), { ...price, value })];
    })
    .sort((a, b) => +fits(b.value.paise, expected) - +fits(a.value.paise, expected));
}

/** "350" or "350.00" alone can be anything, unless it is what 200 ml at ₹1.75 per ml costs. */
function loneNumber(text: string, expected: number[]): Read<{ paise: number }> | undefined {
  const number = /^\s*(\d{2,5}(?:\.\d{2})?)\s*$/.exec(text)?.[1];
  const paise = Math.round(Number(number) * 100);
  return number !== undefined && fits(paise, expected)
    ? { value: { paise }, start: 0, end: text.length }
    : undefined;
}

/** A date that is not part of a licence number or a code. */
const LONE_DATE =
  /(?:(?<![^\s:,(#*@$₹¥^+])|(?<=\d\s*\/\s*\p{L}{1,2}))(?:\d{1,2}[/.-])?\d{1,2}\s?[/-]\s?(?:20)?\d{2}(?!(?!B\d{3})[^\s:,)($₹¥])(?!\s*(?:min|sec|h(?:ou)?rs?|days?|weeks?|months?|years?|times|pieces|pcs)(?:s|utes|onds)?(?!\p{L}))/giu;

/** The first of two dates, as in "07/2026-06/2029": made, and use before. */
const FIRST_OF_TWO =
  /(?<![^\s:,(#*@])\d{2}\/(?:20)?\d{2}(?=\s?[-.,]\s?\d{2}\/(?:20)?\d{2}(?![\d/]))/g;

/** "the period Oct 2025 in this category" */
const isInSentence = (before: string, after: string) =>
  /\p{Ll}{2}/u.test(before) && /\p{Ll}{2}/u.test(after);

/** Signs that a note explains, as in "For #Mfd. and @Use before, see the cap". */
const AFTER_SIGN = /[#*@$₹¥^+]\s*$/;

const byMonth = (a: Guess<'madeOn'>, b: Guess<'madeOn'>) =>
  a.value.year - b.value.year || a.value.month - b.value.month;

/** Stamped dates. The earliest is the date of making, and the other is the last date of use. */
export function guessDate(rows: Row[]): Guess<'madeOn'>[] {
  return (
    rows
      // The middle of "1800-10-22-221" looks like a date.
      .filter(({ captions, plain }) => captions.length === 0 && !readPhone(plain.text))
      .flatMap((row) => {
        const dates = [LONE_DATE, FIRST_OF_TWO, STAMPED_MONTH]
          .flatMap((dates) => [...row.plain.text.matchAll(dates)])
          // "15 November 2026 at 15:35" is when the photo was taken.
          .filter(({ 0: text, index }) => {
            const after = row.plain.text.slice(index + text.length);
            return !/^\s*at\s/i.test(after) && !isInSentence(row.plain.text.slice(0, index), after);
          })
          .flatMap((match) => {
            const date = readDate(match[0]);
            if (!date || date.value.month < 1 || date.value.month > 12) return [];
            const [start, end] = [match.index, match.index + match[0].length];
            const hasSign = AFTER_SIGN.test(row.plain.text.slice(0, start));
            return [{ hasSign, ...guess(flowOf(row, 0), { value: date.value, start, end }) }];
          })
          .sort(byMonth);
        // In "08/26 B027 @ 07/28" the sign of the first date was not read. It is still the first.
        const hasSign = dates.some((date) => date.hasSign);
        return dates.slice(0, 1).map((date) => ({ ...date, hasSign }));
      })
      .sort((a, b) => +b.hasSign - +a.hasSign || byMonth(a, b))
      .slice(0, 1)
      .map(({ value, parts, isGuess }) => ({ value, parts, isGuess }))
  );
}

/** The reader of a photo often misses the last full stop of an email address. */
const EMAIL_WITH_GAP = /[^\s@,;:|()]+@[a-z\d-]+ (?=(?:com|in|co\.in|org|net)(?![a-z\d]))[a-z.]+/i;

interface ContactLine {
  row: Row;
  email: string | undefined;
  phone: string | undefined;
}

/** The lines with an email address or a phone number. */
function contactLines(rows: Row[]): ContactLine[] {
  return rows.flatMap((row) => {
    const { text } = row.plain;
    const email = readEmail(text)?.value ?? EMAIL_WITH_GAP.exec(text)?.[0].replace(' ', '.');
    // In a table, "Phone" stands to the left of the number.
    const beside = rows.find((other) => rightOf(other, rows) === row)?.plain.text ?? '';
    const phone =
      /(?:tel|ph|phone|call|toll|mob|care|contact)(?!\p{L})|(?<!\d)1800(?!\d{10})|\+91|(?<!\d)91[\s-]?[6-9]\d{9}(?!\d)/iu.test(
        `${beside} ${text}`,
      )
        ? readPhone(text)
        : undefined;
    return email || phone ? [{ row, email, phone: phone?.value }] : [];
  });
}

const isNear = (row: Row, other: Row) =>
  row.group === other.group &&
  Math.abs(row.baseline - other.baseline) < other.size * 7 &&
  Math.abs(row.left - other.left) < other.size * 20;

/** Adds an email address or phone number that is close to a contact without one. */
export function completeContact(
  contact: Suggestion<ConsumerCare>,
  rows: Row[],
): Suggestion<ConsumerCare> {
  const own = rows.filter(({ line }) => contact.parts.some((part) => part.line === line));
  const near = contactLines(rows).filter(
    ({ row }) => !own.includes(row) && own.some((other) => isNear(row, other)),
  );
  const { email, phone } = contact.value;
  const added = [
    email === '' ? near.find((line) => line.email) : undefined,
    phone === '' ? near.find((line) => line.phone) : undefined,
  ];
  if (!added.some(Boolean)) return contact;
  const flows = [...new Set(added)].flatMap((line) => (line ? [flowOf(line.row, 0)] : []));
  return {
    value: {
      ...contact.value,
      email: email || (added[0]?.email ?? ''),
      phone: phone || (added[1]?.phone ?? ''),
    },
    parts: [...contact.parts, ...flows.flatMap((flow) => partsOf(flow, 0, flow.text.length))],
    isGuess: true,
  };
}

/** Fills in a missing address with the words that point to it, as in "at the above address". */
export function withReference(
  contact: Suggestion<ConsumerCare>,
  rows: Row[],
): Suggestion<ConsumerCare> {
  if (contact.value.address !== '') return contact;
  for (const row of rows) {
    const flow = flowOf(row, 0);
    const reference = readReference(flow.text);
    if (reference) {
      return {
        value: { ...contact.value, address: reference.value },
        parts: [...contact.parts, ...partsOf(flow, reference.start, reference.end)],
        isGuess: true,
      };
    }
  }
  return contact;
}

/** An email address or phone number, with the other one if it is close by. */
export function guessContact(rows: Row[]): Guess<'consumerCare'>[] {
  const contacts = contactLines(rows);
  const first = contacts.find(({ email }) => email) ?? contacts[0];
  if (!first) return [];
  const near = contacts.filter(({ row }) => isNear(row, first.row));
  const phone = first.phone ?? near.find((contact) => contact.phone)?.phone ?? '';
  const flow = joinFlows(
    ...near
      .filter((contact) => contact === first || contact.phone === phone)
      .map(({ row }) => flowOf(row, 0)),
  );
  const value = { name: '', address: '', phone, email: first.email ?? '' };
  return [guess(flow, { value, start: 0, end: flow.text.length })];
}

/** What people buy in packs. A line that ends with one of these is likely to be the product. */
const GOODS =
  'soaps?|(?:bathing|beauty|cleansing|detergent) bars?|shampoo?|conditioner|oils?|creams?|lotion|' +
  'moisturi[sz]er|(?:face|body|hand|dish) ?wash|toothpaste|talc|powder|balm|serum|gel|sunscreen|' +
  'deodorant|perfume|detergent|cleaner|disinfectant|sanitary (?:pads?|napkins?)|diapers?|tissues|' +
  'napkins|towels?|wipes|candles?|incense sticks|agarbatti|biscuits?|cookies|namkeen|chips|snacks?|' +
  'noodles|pasta|atta|flour|rice|dal|sugar|salt|tea|coffee|honey|jam|pickle|ketchup|sauce|ghee|' +
  'nuggets|paneer|poha|upma|oats|muesli|bhujia|papad|mixture|rusk|cakes?|bread|wafers|popcorn|' +
  'peanuts|almonds|cashews|raisins|dates|dry ?fruits|makhana|lassi|curd|soup|vinegar|syrup|drink|' +
  'butter|juice|masala|spices|chocolates?|candy|bulbs?|batter(?:y|ies)|cable|charger|bottles?|' +
  'books?|notebooks?|mouse|keyboard|adhesive|glue|concealer|eyeliner|kajal|lipstick|foundation|' +
  '(?:eye|gel) patches|(?:antiseptic|disinfectant|dishwash|cleaning) liquid|pens?|pencils?|toys?|socks|brush(?:es)?|staplers?|staples|flasks?|sponges?|scrub(?: pads?|bers?)?|earphones|headphones|earbuds|speakers?|power ?banks?|adaptors?|erasers?|sharpeners?|markers?|scissors|tapes?|lighters?|matches|(?:zip|garbage|carry|storage) bags?|containers?|bowls?|mugs?|plates?|spoons?|gloss|mascara|primer|toner|scrubs?|razors?|masks?|gloves|repellent';
const ENDS_WITH_GOODS = new RegExp(String.raw`(?:^|[\s(]|\p{L}(?=oil))(?:${GOODS})[\s.]*$`, 'iu');

/** Words from advice, tables and addresses, which are often set larger than the product name. */
const NOT_ABOUT_GOODS =
  /(?<!\p{L})(?:stored?|storage|sunlight|keep|a cool|cool,|hygienic|refrigerat\p{L}*|airtight|recycl\p{L}*|dispose|segregate|waste|litter|contains?|allergens?|ingredients?|nutrition\p{L}*|energy|kcal|serv(?:es?|ings?)|added|total (?:sugars?|fat)|road|street|estate|nagar|marg|plot|crossing|for best|use|using|our|your|this|designed|(?:\d+\s?(?:st|nd|rd|th)|ground|first) floor|dist(?:rict)?|taluka?|\p{L}*number|code|batch|please|visit|scan|call|address|warning|caution|directions?|before|after|open(?:ed|ing)?)(?!\p{L})/iu;

/** A short line such as "Almond Hair Oil", or "Bathing bar" before "Made in India". */
export function guessGoods(rows: Row[]): Guess<'commonName'>[] {
  return rows
    .flatMap((row) => {
      const { text } = row.plain;
      // "PANEER NUGGETS: a favourite with everyone", or "(SHAMPOO - SURFACTANT BASED)"
      const heading = text.split(/:|\snet\s|\s-\s/i)[0] as string;
      const words = ENDS_WITH_GOODS.test(heading) ? heading : text.slice(0, row.captions[0]?.start);
      const end = words.trimEnd().replace(/\.$/, '').length;
      const start = /^[\s(]*/.exec(words)?.[0].length ?? 0;
      const isShort = words.trim().split(/\s+/).length <= 6 && !/[,;:%&\d]|\.\s*\S/.test(words);
      if (!isShort || !ENDS_WITH_GOODS.test(words) || NOT_ABOUT_GOODS.test(words)) return [];
      // The last word of a sentence can stand on a line of its own.
      if (/^\p{Ll}+\.?$/u.test(words.trim())) return [];
      const flow = joinFlows(
        ...linesOfName(row, rows).map((line) => flowOf(line, 0)),
        flowOf(row, 0),
      );
      const lead = flow.text.length - text.length;
      const to = lead + end;
      const from = lead === 0 ? start : 0;
      const value = { text: printed(flow, from, to) };
      const suggestion = guess(flow, { value, start: from, end: to });
      // One short word, such as "oil", is more often part of a picture.
      const isName = to - from > 5;
      const isRepeated = isElsewhere(words.slice(start, end), row, rows);
      return [{ suggestion, isRepeated, size: isName ? row.size : 0 }];
    })
    .sort((a, b) => +b.isRepeated - +a.isRepeated || b.size - a.size)
    .map(({ suggestion }) => suggestion);
}

/** The lines above that belong to the same name, as in "DISINFECTANT / SURFACE / CLEANER". */
function linesOfName(row: Row, rows: Row[]): Row[] {
  const isCapitals = (line: Row) => line.plain.text === line.plain.text.toUpperCase();
  const lines: Row[] = [];
  for (let last = row; lines.length < 2;) {
    const above = rows.find(
      (other) => below(other, rows) === last || centredBelow(other, rows, 2) === last,
    );
    const belongs =
      above &&
      isCapitals(above) &&
      isCapitals(row) &&
      above.captions.length === 0 &&
      Math.max(above.size, last.size) < Math.min(above.size, last.size) * 1.4 &&
      /^[\p{L}' -]{4,}$/u.test(above.plain.text) &&
      !NOT_ABOUT_GOODS.test(above.plain.text) &&
      [...lines, above, row]
        .map(({ plain }) => plain.text)
        .join(' ')
        .split(/\s+/).length <= 5;
    if (!belongs) break;
    lines.unshift(above);
    last = above;
  }
  return lines;
}

const COUNTED_GOODS = new RegExp(
  String.raw`\(\s*\d+\s*(?:n|u|nos?|pcs?|units?)?\s+((?:\p{L}+\s+){0,3}(?:${GOODS}))(?!\p{L})`,
  'iu',
);

/** What is counted in the quantity, as in "1 N (1000 Staples)". */
export function guessCountedGoods(rows: Row[]): Guess<'commonName'>[] {
  return rows.flatMap((row) => {
    const match = COUNTED_GOODS.exec(row.plain.text);
    if (!match) return [];
    const words = match[1] as string;
    const end = match.index + match[0].length;
    const flow = flowOf(row, 0);
    const value = { text: printed(flow, end - words.length, end) };
    return [guess(flow, { value, start: end - words.length, end })];
  });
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
      // A list of ingredients repeats its own words, as in "Batter [Wheat Flour (Maida), Starch]".
      const { text: line } = row.plain;
      const isIngredient =
        /[,([]\s*$/.test(line.slice(0, index)) ||
        /^\s*[,([\])]/.test(line.slice(index + text.length));
      if (isIngredient) continue;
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
  /[%₹@]|\d{6}|\/\S*\d|(?<!\p{L})(?:save|free|extra|new|offer|rs|worth|buy|taxes|per|tel|phone|pvt|ltd)(?!\p{L})|(?<!\p{L})india\.$/iu;

/** Without a caption, the product name is usually the largest text after the brand. */
export function guessName(rows: Row[], parties: Suggestion<Party>[]): Guess<'commonName'>[] {
  const candidates = rows
    .filter(({ plain, captions }) => {
      const isWords = (plain.original.match(/[\p{L}\p{M}]/gu)?.length ?? 0) >= 3;
      const isName =
        !/^\P{L}*\p{Ll}/u.test(plain.text) &&
        !/\d{3}/.test(plain.text) &&
        !NOT_A_NAME.test(plain.text) &&
        !NOT_ABOUT_GOODS.test(plain.text) &&
        !readDate(plain.text);
      return isWords && captions.length === 0 && isName;
    })
    .sort((a, b) => b.size - a.size);
  const [largest, second] = candidates;
  const sizes = rows.map(({ size }) => size).sort((a, b) => a - b);
  // The back of a pack often has no name, and all of its text is about as large.
  const isLarge = largest && largest.size >= 1.5 * (sizes[Math.floor(sizes.length / 2)] as number);
  if (!isLarge) return [];

  const firstWord = largest.plain.original.split(/\s/)[0]?.toLowerCase() ?? '';
  const isBrand = parties.some(({ value }) => value.name.toLowerCase().startsWith(firstWord));
  const row = second && (isBrand || second.size > 0.3 * largest.size) ? second : largest;
  const flow = flowOf(row, 0);
  const text = printed(flow, 0, flow.text.length);
  return [{ value: { text }, parts: partsOf(flow, 0, flow.text.length), isGuess: true }];
}
