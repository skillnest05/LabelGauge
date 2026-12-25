import type { FieldName, LabelFields, Party } from '../rules/types';
import type { CaptionKind } from './captions';
import { readContact } from './contact';
import {
  below,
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
import { readParty } from './party';
import {
  readAmount,
  readDate,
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
  [K in Exclude<FieldName, 'originDot'>]: Suggestion<ValueOf<K>>[];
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
  const of = (...kinds: CaptionKind[]) =>
    kinds.flatMap((kind) => found.filter((item) => item.caption.kind === kind));

  /** Reads a value beside or below each caption. */
  const readAll = <T>(
    items: Found[],
    read: (text: string, caption: string) => Read<T> | undefined,
  ) =>
    items.flatMap((item) => {
      const captionLength = captionLengthOf(item);
      for (const flow of valueFlows(item, rows)) {
        const after = flow.text.slice(captionLength);
        const value = read(after, flow.text.slice(0, captionLength));
        if (value) return [{ flow, value: value.value, end: captionLength + value.end }];
      }
      return [];
    });
  const suggest = <T>({ flow, value, end }: { flow: Flow; value: T; end: number }) => ({
    value,
    parts: partsOf(flow, 0, end),
    isGuess: false,
  });

  const allText = rows.map((row) => {
    const next = below(row, rows);
    return next ? `${row.plain.text} ${next.plain.text}` : row.plain.text;
  });
  const isInclusive = allText.some(saysInclusiveOfTaxes);

  const parties = (kind: 'maker' | 'packer' | 'importer') =>
    of(kind).flatMap((item) => bestParty(item, rows));
  const maker = parties('maker');
  const packer = parties('packer');
  const importer = parties('importer');

  return {
    maker: distinct(maker),
    packer: distinct(packer),
    importer: distinct(importer),
    countryOfOrigin: distinct(readAll(of('countryOfOrigin', 'madeIn'), readWords).map(suggest)),
    commonName: distinct([
      ...readAll(of('commonName'), readWords).map(suggest),
      ...guessName(rows, [...maker, ...packer, ...importer]),
    ]),
    netQuantity: distinct([
      ...[
        ...readAll(of('netQuantity'), (text) => readAmount(text, true)),
        ...readAll(of('quantity'), (text) => readAmount(text)),
      ].map(({ flow, value, end }) => {
        const wording = end + restOfWording(flow.text.slice(end));
        const text = printed(flow, 0, wording);
        return { value: { ...value, text }, parts: partsOf(flow, 0, wording), isGuess: false };
      }),
      ...guessQuantity(rows),
    ]),
    madeOn: distinct(readAll(of('madeOn', 'packedOn', 'importedOn'), readDate).map(suggest)),
    mrp: distinct(
      readAll(of('mrp'), readPrice).map((item) =>
        suggest({
          ...item,
          value: { ...item.value, saysInclusiveOfAllTaxes: isInclusive },
        }),
      ),
    ),
    unitPrice: distinct([
      ...readAll(of('unitPrice'), (text, caption) => {
        const value = readUnitPrice(caption + text);
        return value && { ...value, end: value.end - caption.length };
      }).map(suggest),
      ...guessUnitPrice(rows),
    ]),
    consumerCare: distinct(bestContact(of('consumerCare'), rows, { maker, packer, importer })),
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

/** Places to look for a value: beside the caption, then across the row, then below. */
function valueFlows(item: Found, rows: Row[]): Flow[] {
  const { flow, reachesEnd } = onSameLine(item);
  const flows = [flow];
  if (!reachesEnd) return flows;

  let across = flow;
  let next = rightOf(item.row, rows);
  for (let steps = 0; next && steps < 3; steps++) {
    const text = uncaptioned(next);
    if (!text) break;
    across = joinFlows(across, text);
    flows.push(across);
    next = rightOf(next, rows);
  }
  const under = uncaptioned(below(item.row, rows));
  if (under) flows.push(joinFlows(flow, under));
  return flows;
}

const STARTS_WITH_CONTACT = /^(?:ph|tel|call|mob|toll|e-?mail|\+?\d[\d -]{7}|\S+@)/i;

/** The phone or email line of a consumer care contact is often set a little further down. */
function contactLineBelow(row: Row, rows: Row[], left: number, keep: CaptionKind[]) {
  const next = keep.includes('consumerCare') ? below(row, rows, left, 3) : undefined;
  return next && STARTS_WITH_CONTACT.test(next.plain.text) ? next : undefined;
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
    const next = below(row, rows, last.left) ?? contactLineBelow(row, rows, last.left, keep);
    if (!next || next.size > row.size * 1.2 || next.size < row.size * 0.8) return text;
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
  const best = read.find((party) => party.hasPin) ?? read[0];
  if (!best) return [];
  const { name, address, end, flow } = best;
  return [{ value: { name, address }, parts: partsOf(flow, 0, end), isGuess: false }];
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

/** Reads a few plain words, such as a product name or a country. */
function readWords(text: string): Read<{ text: string }> | undefined {
  const match = /^[\s:./|-]*(\p{L}(?:(?!\s{2})[^.;|\n])*)/u.exec(text);
  const words = match?.[1]?.trim();
  if (!match || !words) return undefined;
  return { value: { text: words }, start: 0, end: match[0].trimEnd().length };
}

/** How much text after the amount still belongs to it, such as "when packed". */
function restOfWording(text: string): number {
  return /^(?:(?!\s{2}|\.\s|\.$|[|;\n]).)*/u.exec(text)?.[0].length ?? 0;
}

/** A line that says only "500 g" or "1 L". */
function guessQuantity(rows: Row[]): Suggestion<ValueOf<'netQuantity'>>[] {
  return rows.flatMap((row) => {
    const amount = readAmount(row.plain.text);
    const isWholeLine = amount?.start === 0 && amount.end === row.plain.text.length;
    if (!isWholeLine || amount.value.kind === 'count') return [];
    const flow = flowOf(row, 0);
    const text = printed(flow, 0, flow.text.length);
    return [
      { value: { ...amount.value, text }, parts: partsOf(flow, 0, amount.end), isGuess: true },
    ];
  });
}

/** A price per unit without a caption, such as "₹0.50/ml". */
function guessUnitPrice(rows: Row[]): Suggestion<ValueOf<'unitPrice'>>[] {
  return rows.flatMap((row) => {
    const price = readUnitPrice(row.plain.text, true);
    if (!price) return [];
    const flow = flowOf(row, 0);
    return [{ value: price.value, parts: partsOf(flow, price.start, price.end), isGuess: true }];
  });
}

const NOT_A_NAME =
  /[%₹@]|\d{6}|(?<!\p{L})(?:save|free|extra|new|offer|rs|worth|buy|taxes|per|tel|phone|pvt|ltd)(?!\p{L})/iu;

/** Without a caption, the product name is usually the largest text after the brand. */
function guessName(rows: Row[], parties: Suggestion<Party>[]): Suggestion<{ text: string }>[] {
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
