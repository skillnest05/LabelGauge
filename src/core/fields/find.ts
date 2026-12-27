import type { FieldName, HandTyped, LabelFields, Party } from '../rules/types';
import type { CaptionKind } from './captions';
import { movedValues } from './columns';
import { readContact } from './contact';
import {
  below,
  centredBelow,
  flowOf,
  joinFlows,
  partsOf,
  printed,
  rightOf,
  toRows,
  type Flow,
  type LabelLine,
  type LinePart,
  type PlacedCaption,
  type Row,
} from './layout';
import {
  completeContact,
  expectedPrices,
  fits,
  guessContact,
  guessCountedGoods,
  guessDate,
  guessGoods,
  guessRepeatedGoods,
  guessMaker,
  guessName,
  guessPrice,
  guessPricePair,
  guessQuantity,
  guessUnitPrice,
  withReference,
} from './guesses';
import { goesOnWithCompany, readParty } from './party';
import { findBestBefore, findDimensions } from './some-products';
import {
  PIN_CODE,
  readAmount,
  readDate,
  isSpacedPrice,
  isUnclearPrice,
  readPrice,
  readUnitPrice,
  saysInclusiveOfTaxes,
  type Read,
} from './values';

type ValueOf<K extends FieldName> = Extract<LabelFields[K], { state: 'present' }>['value'];

export interface Suggestion<T> {
  value: T;
  /** The printed text it came from, captions included. */
  parts: LinePart[];
  /** True when no caption named it, so it needs a closer look. */
  isGuess: boolean;
}

/** What was found for each detail, best first. The user confirms or corrects every one. */
export type Suggestions = {
  [K in Exclude<FieldName, HandTyped>]: Suggestion<ValueOf<K>>[];
};

interface Found {
  row: Row;
  caption: PlacedCaption;
}

/** From the start of a caption, including any half on the line above, to `end` on its own line. */
function flowFrom({ row, caption }: Found, end?: number): Flow {
  const flow = flowOf(row, caption.start, end);
  return caption.lead ? joinFlows(caption.lead, flow) : flow;
}

const captionLengthOf = ({ row, caption }: Found) =>
  flowFrom({ row, caption }, caption.end).text.length;

/** Finds the required details in the text of a label. It never decides that one is missing. */
export function findDetails(lines: LabelLine[]): Suggestions {
  const rows = toRows(lines);
  const found = rows.flatMap((row) =>
    row.captions
      .filter((caption) => !caption.isFirstHalf)
      .map((caption): Found => ({ row, caption })),
  );
  const moved = movedValues(rows);
  const of = (...kinds: CaptionKind[]) =>
    kinds.flatMap((kind) => found.filter((item) => item.caption.kind === kind));

  /** Reads a value beside or below each caption. */
  const readAll = <T>(
    items: Found[],
    read: (text: string, caption: string) => Read<T> | undefined,
  ) =>
    items.flatMap((item) => {
      const captionLength = captionLengthOf(item);
      for (const { flow, offset } of valueFlows(item, rows, moved)) {
        const after = flow.text.slice(captionLength);
        const value = read(after, flow.text.slice(0, captionLength));
        if (value) return [{ flow, offset, value: value.value, end: captionLength + value.end }];
      }
      return [];
    });
  const suggest = <T>({ flow, offset, value, end }: { value: T; end: number } & ValueFlow) => ({
    value,
    parts: partsOf(flow, 0, end),
    isGuess: offset === 'moved',
  });

  const allText = rows.map((row) => {
    const next = below(row, rows);
    return next ? `${row.plain.text} ${next.plain.text}` : row.plain.text;
  });
  const isInclusive = allText.some(saysInclusiveOfTaxes);
  const hasSeveralMakers = allText.some((text) => BY_BATCH.test(text));

  const parties = (kind: 'maker' | 'packer' | 'importer') =>
    of(kind).flatMap((item) => bestParty(item, rows));
  const maker = asked(parties('maker'), hasSeveralMakers);
  const packer = parties('packer');
  const importer = parties('importer');

  const hasParty = [maker, packer, importer].some((found) => found.length > 0);
  // A date that is not level may belong to the caption above or below, such as "Use by".
  const madeOn = firstDates(
    readAll(of('madeOn', 'packedOn', 'importedOn'), readDate).map((item) => ({
      ...suggest(item),
      isGuess: item.offset !== undefined,
    })),
    guessDate(rows),
  );
  const mrp = readAll(of('mrp'), (text) => readPrice(text, true)).map((item) => {
    const value = { ...item.value, saysInclusiveOfAllTaxes: isInclusive };
    const found = suggest({ ...item, value });
    const text = item.flow.text;
    const isUnclear = isSpacedPrice(text.slice(0, item.end)) || isUnclearPrice(text);
    return { ...found, isGuess: found.isGuess || isUnclear };
  });
  const consumerCare = bestContact(of('consumerCare'), rows, { maker, packer, importer }).map(
    (contact) => completeContact(contact, rows),
  );

  const captioned = [
    ...readAll(of('netQuantity'), (text) => readAmount(text, true)),
    ...readAll(of('quantity'), (text) => readAmount(text)),
  ].map(({ flow, offset, value, end }) => {
    const wording = end + restOfWording(flow.text.slice(end));
    const text = printed(flow, 0, wording);
    const isGuess = offset === 'moved';
    return { value: { ...value, text }, parts: partsOf(flow, 0, wording), isGuess };
  });
  // A number without a unit may belong to something else if it is not on the line of its caption.
  const isDoubtful = ({ value, parts }: (typeof captioned)[number]) =>
    value.unitShown === 'other' && new Set(parts.map(({ line }) => line)).size > 1;
  const netQuantity = distinct([
    ...captioned.filter((item) => !isDoubtful(item)),
    ...guessQuantity(rows),
    ...captioned.filter(isDoubtful),
  ]);
  const unitPrice = distinct([
    ...readAll(of('unitPrice'), (text, caption) => {
      const value = readUnitPrice(caption + text);
      return value && { ...value, end: value.end - caption.length };
    }).map(suggest),
    ...guessUnitPrice(rows),
  ]);
  // A price and a price per unit that fit the quantity prove each other, wherever they are stamped.
  const pair = guessPricePair(rows, netQuantity, isInclusive);
  const needsPair = mrp.length === 0 || unitPrice.length === 0;
  const unitPrices = distinct([...(needsPair ? pair.unitPrice : []), ...unitPrice]);
  const expected = expectedPrices(unitPrices, netQuantity);
  const guessedPrices = [...pair.mrp, ...guessPrice(rows, isInclusive, expected)];
  /** A captioned price that is not what the quantity costs may be another number, such as a "2". */
  const proven =
    mrp.length > 0 && !mrp.some(({ value }) => fits(value.paise, expected))
      ? guessedPrices.filter(({ value }) => fits(value.paise, expected))
      : [];
  const prices =
    mrp.length === 0
      ? guessedPrices
      : proven.length === 0
        ? mrp
        : [...proven, ...mrp].map((price) => ({ ...price, isGuess: true }));
  // A generic name says what the product is. A product name often starts with the brand.
  const isGeneric = ({ row, caption }: Found) =>
    /common|generic|commodity/i.test(row.plain.text.slice(caption.start, caption.end));
  const names = of('commonName').sort((a, b) => +isGeneric(b) - +isGeneric(a));

  return {
    maker: distinct(hasParty ? maker : guessMaker(rows)),
    packer: distinct(packer),
    importer: distinct(importer),
    countryOfOrigin: distinct(readAll(of('countryOfOrigin', 'madeIn'), readCountry).map(suggest)),
    commonName: distinct([
      ...readAll(names, readWords).map(suggest),
      ...guessCountedGoods(rows),
      ...guessGoods(rows),
      ...guessRepeatedGoods(rows),
      ...guessName(rows, [...maker, ...packer, ...importer]),
    ]),
    netQuantity,
    madeOn: distinct(madeOn),
    mrp: distinct(prices),
    unitPrice: unitPrices,
    dimensions: findDimensions(rows),
    bestBefore: findBestBefore(rows),
    consumerCare: distinct(
      (consumerCare.length > 0 ? consumerCare : guessContact(rows)).map((contact) =>
        withReference(contact, rows),
      ),
    ),
  };
}

/** Text on the label that no suggestion uses. */
export function otherText(lines: LabelLine[], used: LinePart[]): string {
  return lines
    .map(({ text }, line) => {
      // Not [...text], which counts an emoji once although it fills two places.
      const letters = text.split('').map((_, i) => i);
      const isUsed = (i: number) =>
        used.some((part) => part.line === line && i >= part.start && i < part.end);
      return letters
        .map((i) => (isUsed(i) ? ' ' : text[i]))
        .join('')
        .trim();
    })
    .filter((text) => text !== '')
    .join('\n');
}

type DateSuggestion = Suggestion<ValueOf<'madeOn'>>;

/**
 * A pack is made before anything else that is stamped on it. An earlier date than the captioned one
 * means that one of them was read or matched wrongly, so the user has to look.
 */
function firstDates(captioned: DateSuggestion[], stamped: DateSuggestion[]): DateSuggestion[] {
  const months = ({ value }: DateSuggestion) => value.year * 12 + value.month;
  const [date] = captioned;
  if (!date) return stamped;
  const earlier = stamped.filter((other) => {
    const difference = months(date) - months(other);
    return difference > 0 && difference <= 60;
  });
  if (earlier.length === 0) return captioned;
  return [...earlier, ...captioned].map((other) => ({ ...other, isGuess: true }));
}

/** "For the name of the manufacturer, read the second character of the batch number." */
const BY_BATCH =
  /(?<!\p{L})(?:characters?|letters?|digits?|alphabets?)(?!\p{L}).{0,25}(?:batch|lot|code)(?!\p{L})/iu;

/** Only one company made the product, so the user has to choose when two are named. */
function asked(makers: Suggestion<Party>[], isByBatch: boolean): Suggestion<Party>[] {
  const names = new Set(makers.map(({ value }) => value.name.toLowerCase()));
  return isByBatch || names.size > 1
    ? makers.map((maker) => ({ ...maker, isGuess: true }))
    : makers;
}

function distinct<T>(suggestions: Suggestion<T>[]): Suggestion<T>[] {
  const seen = new Set<string>();
  return suggestions.filter(({ value }) => {
    const key = JSON.stringify(value);
    return !seen.has(key) && seen.add(key);
  });
}

/** From the caption to the next caption on the line, or to the end of the line. */
function onSameLine(item: Found): { flow: Flow; reachesEnd: boolean } {
  const next = item.row.captions.find((other) => other.start >= item.caption.end);
  return { flow: flowFrom(item, next?.start), reachesEnd: !next };
}

/** A line up to its first caption, or `undefined` if it starts with one. */
function uncaptioned(row: Row | undefined): Flow | undefined {
  const end = row?.captions[0]?.start;
  return row && end !== 0 ? flowOf(row, 0, end) : undefined;
}

interface ValueFlow {
  flow: Flow;
  /** Set when the value is not on the same height as its caption, and may belong to another. */
  offset?: 'not level' | 'moved' | undefined;
}

/** Whether a value could just as well belong to the caption above or below. */
function isNearAnotherCaption(value: Row, caption: Row, rows: Row[]): boolean {
  const offset = Math.abs(value.baseline - caption.baseline);
  return rows.some(
    (other) =>
      other !== caption &&
      other.group === caption.group &&
      other.captions.length > 0 &&
      Math.abs(other.left - caption.left) < caption.size * 3 &&
      Math.abs(other.baseline - value.baseline) < offset * 2.5,
  );
}

/** Places to look for a value: beside the caption, then across the row, then below. */
function valueFlows(item: Found, rows: Row[], moved: Map<Row, Row>): ValueFlow[] {
  const { flow, reachesEnd } = onSameLine(item);
  const flows: ValueFlow[] = [{ flow }];
  if (!reachesEnd) return flows;
  const value = moved.get(item.row);
  if (value) return [...flows, { flow: joinFlows(flow, flowOf(value, 0)), offset: 'moved' }];

  let across = flow;
  let next = rightOf(item.row, rows);
  for (let steps = 0; next && steps < 3; steps++) {
    const text = uncaptioned(next);
    if (!text) break;
    across = joinFlows(across, text);
    const isUnclear = isNearAnotherCaption(next, item.row, rows);
    flows.push({ flow: across, offset: isUnclear ? 'not level' : undefined });
    next = rightOf(next, rows);
  }
  const under = uncaptioned(below(item.row, rows) ?? centredBelow(item.row, rows));
  if (under) flows.push({ flow: joinFlows(flow, under) });
  return flows;
}

const STARTS_WITH_CONTACT = /^(?:ph|tel|call|mob|toll|e-?mail|\+?\d[\d -]{7}|\S+@)/i;

/** The phone or email line of a consumer care contact is often set a little further down. */
function contactLineBelow(row: Row, rows: Row[], left: number, keep: CaptionKind[]) {
  const next = keep.includes('consumerCare') ? below(row, rows, left, 3) : undefined;
  return next && STARTS_WITH_CONTACT.test(next.plain.text) ? next : undefined;
}

/** The next line of a paragraph, which is set to the left or centred. */
function nextLine(row: Row, rows: Row[], left: number): Row | undefined {
  return [below(row, rows, left), below(row, rows), centredBelow(row, rows, 2)]
    .filter((next) => next !== undefined)
    .sort((a, b) => a.baseline - b.baseline)[0];
}

/** Continues a paragraph downwards until a new caption or a gap. `keep` lists captions to read past. */
function paragraph(
  flow: Flow,
  last: Row,
  rows: Row[],
  keep: CaptionKind[] = [],
  captionColumn?: Row,
): Flow {
  let text = flow;
  let row = last;
  for (;;) {
    const next = nextLine(row, rows, last.left) ?? contactLineBelow(row, rows, last.left, keep);
    if (!next) return text;
    // The end of an address is sometimes set smaller. A PIN code shows that it belongs to it.
    const hasPinSoon = [next, below(next, rows)].some((line) =>
      PIN_CODE.test(line?.plain.text ?? ''),
    );
    const isRestOfAddress = !PIN_CODE.test(text.text) && hasPinSoon;
    const isRestOfName = goesOnWithCompany(text.text, next.plain.text);
    const goesOn = isRestOfName || /,\s*$/.test(text.text);
    const least = isRestOfAddress ? 0.6 : goesOn ? 0.7 : 0.8;
    if (next.size > row.size / (least + 0.03) || next.size < row.size * least) return text;
    // In a table, a new entry in the caption column starts a new detail.
    const isNextEntry =
      captionColumn &&
      rows.some(
        (other) =>
          other.group === next.group &&
          Math.abs(other.left - captionColumn.left) < next.size * 1.5 &&
          Math.abs(other.baseline - next.baseline) < next.size * 0.6,
      );
    const stop = next.captions.find((caption) => !keep.includes(caption.kind));
    if (isNextEntry || stop?.start === 0) return text;
    text = joinFlows(text, flowOf(next, 0, stop?.start));
    if (stop) return text;
    row = next;
  }
}

/** Paragraphs that may belong to a caption: beside it, across the row, or below. */
function paragraphsFor(item: Found, rows: Row[], keep: CaptionKind[] = []): Flow[] {
  const { row, caption } = item;
  const stop = row.captions.find(
    (other) => other.start >= caption.end && !keep.includes(other.kind),
  );
  const own = flowFrom(item, stop?.start);
  if (stop) return [own];
  const isBlank = !/[\p{L}\p{N}]/u.test(own.text.slice(captionLengthOf(item)));
  const flows = [paragraph(own, row, rows, keep)];
  if (!isBlank) return flows;

  let next = rightOf(row, rows);
  // Steps over a colon that stands in its own column.
  while (next && !/[\p{L}\p{N}]/u.test(next.plain.text)) next = rightOf(next, rows);
  const across = next && uncaptioned(next);
  if (next && across) {
    flows.unshift(joinFlows(own, paragraph(across, next, rows, keep, row)));
  }
  return flows;
}

function bestParty(item: Found, rows: Row[]): Suggestion<Party>[] {
  const captionLength = captionLengthOf(item);
  const read = paragraphsFor(item, rows).flatMap((flow) => {
    const party = readParty(flow, captionLength);
    return party ? [{ ...party, flow }] : [];
  });
  const best =
    read.find((party) => party.hasPin) ?? read.find((party) => party.address !== '') ?? read[0];
  if (!best) return [];
  const { name, address, end, flow, isUnclear } = best;
  const parts = partsOf(flow, 0, end);
  if (/(?<!\p{L})at$/iu.test(item.row.plain.text.slice(item.caption.start, item.caption.end))) {
    const whole = [name, address].filter((text) => text !== '').join(', ');
    return [{ value: { name: '', address: whole }, parts, isGuess: true }];
  }
  return [{ value: { name, address }, parts, isGuess: isUnclear }];
}

function bestContact(
  items: Found[],
  rows: Row[],
  parties: Record<'maker' | 'packer' | 'importer', Suggestion<Party>[]>,
): Suggestion<ValueOf<'consumerCare'>>[] {
  const addresses = {
    maker: (parties.maker[0] ?? parties.packer[0])?.value.address ?? '',
    importer: parties.importer[0]?.value.address ?? '',
  };
  return items
    .flatMap((item) =>
      paragraphsFor(item, rows, ['consumerCare']).map((flow) => ({
        flow,
        ...readContact(flow, captionLengthOf(item), addresses),
      })),
    )
    .filter(({ value }) => value.phone !== '' || value.email !== '')
    .map((contact) => ({
      ...contact,
      filled: Object.values(contact.value).filter((text) => text !== '').length,
    }))
    .sort((a, b) => b.filled - a.filled)
    .map(({ value, flow, end }) => ({ value, parts: partsOf(flow, 0, end), isGuess: false }));
}

/** Words up to a full stop. The first may be letters with full stops, such as "P.R.C.". */
const WORDS =
  /^[\s:./|-]*((?:(?:\p{Lu}\.){2,}|\p{Lu}\.\p{Lu}(?!\p{L})|\p{L})(?:(?!\s{2})[^.;|\n])*)/u;

/** Reads a few plain words, such as a product name or a country. */
function readWords(text: string): Read<{ text: string }> | undefined {
  const match = WORDS.exec(text);
  const words = match?.[1]?.trim();
  if (!match || !words) return undefined;
  return { value: { text: words }, start: 0, end: match[0].trimEnd().length };
}

/** "Made in India for export only" names India. */
function readCountry(text: string): Read<{ text: string }> | undefined {
  const words = readWords(text);
  const country = words?.value.text.replace(/\s+(?:for|by|under)(?!\p{L}).*$/iu, '');
  return words && country ? { ...words, value: { text: country } } : words;
}

/** How much text after the amount still belongs to it, such as "when packed". */
function restOfWording(text: string): number {
  return /^(?:(?!\s{2}|\.\s|\.$|[|;\n]).)*/u.exec(text)?.[0].length ?? 0;
}
