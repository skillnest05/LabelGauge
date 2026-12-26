import { findCaptions, findSplitCaption, type Caption } from './captions';
import { originalRange, toPlain, type PlainText } from './text';

/** A line of text on the artwork, with its position in millimetres. */
export interface LabelLine {
  text: string;
  /** Page number, from 1. */
  page: number;
  /** Where the baseline starts, measured from the top left of the page. */
  start: [x: number, y: number];
  /** Direction of the text in degrees. 0 reads left to right, 90 reads downwards. */
  angle: number;
  lengthMm: number;
  sizeMm: number;
}

/** Part of a line: `line` is its place in the list, and `start` and `end` are places in its text. */
export interface LinePart {
  line: number;
  start: number;
  end: number;
}

export interface PlacedCaption extends Caption {
  /** The first half, when the caption starts on the line above. */
  lead?: Flow;
  /** The rest of the caption is on the line below, and that is the one to read. */
  isFirstHalf?: boolean;
}

/** A line as its reader sees it, so turned text works like level text. */
export interface Row {
  line: number;
  plain: PlainText;
  captions: PlacedCaption[];
  /** Lines with the same page and direction. */
  group: string;
  left: number;
  right: number;
  baseline: number;
  size: number;
}

export function toRows(lines: LabelLine[]): Row[] {
  const rows = lines.map(({ text, page, start: [x, y], angle, lengthMm, sizeMm }, line) => {
    const turn = (angle * Math.PI) / 180;
    const left = x * Math.cos(turn) + y * Math.sin(turn);
    const plain = toPlain(text);
    return {
      line,
      plain,
      captions: findCaptions(plain.text),
      group: `${page}/${(Math.round(angle) + 360) % 360}`,
      left,
      right: left + lengthMm,
      baseline: y * Math.cos(turn) - x * Math.sin(turn),
      size: sizeMm,
    };
  });
  for (const row of rows) joinSplitCaption(row, below(row, rows));
  return rows;
}

function joinSplitCaption(row: Row, next: Row | undefined): void {
  const split = next && findSplitCaption(row.plain.text, next.plain.text);
  if (!split) return;
  const { kind, start, end } = split;
  const lineEnd = row.plain.text.length;
  // On this line, the first half ends the detail before it.
  row.captions = row.captions.filter((caption) => caption.start < start);
  row.captions.push({ kind, start, end: lineEnd, isFirstHalf: true });
  next.captions.unshift({ kind, start: 0, end: end - lineEnd - 1, lead: flowOf(row, start) });
}

/** The nearest text to the right on the same row, as in a table. */
export function rightOf(row: Row, rows: Row[]): Row | undefined {
  return rows
    .filter(
      (other) =>
        other !== row &&
        other.group === row.group &&
        other.left > row.right - row.size * 0.5 &&
        other.left - row.right < row.size * 25 &&
        Math.abs(other.baseline - row.baseline) < Math.max(row.size, other.size) * 0.6,
    )
    .sort((a, b) => a.left - b.left)[0];
}

/**
 * The next line down in the same column. `left` is where the column starts, and `reach` is the
 * largest distance in line heights.
 */
export function below(row: Row, rows: Row[], left = row.left, reach = 2): Row | undefined {
  const drop = (other: Row) => other.baseline - row.baseline;
  return rows
    .filter((other) => {
      const size = Math.max(row.size, other.size);
      return (
        other !== row &&
        other.group === row.group &&
        drop(other) > size * 0.6 &&
        drop(other) < size * reach &&
        Math.abs(other.left - left) < size * 1.5
      );
    })
    .sort((a, b) => drop(a) - drop(b))[0];
}

/** The next line down when both are centred, as on the front of a box. */
export function centredBelow(row: Row, rows: Row[], reach = 3): Row | undefined {
  const middle = (row.left + row.right) / 2;
  const centred = rows.filter(
    (other) => Math.abs((other.left + other.right) / 2 - middle) < row.size * 1.5,
  );
  return centred
    .map((other) => below(row, [other], other.left, reach))
    .filter((other) => other !== undefined)
    .sort((a, b) => a.baseline - b.baseline)[0];
}

/** Text that reads on from line to line. `from[i]` is the row and place that letter `i` came from. */
export interface Flow {
  text: string;
  from: { row: Row; index: number }[];
}

export function flowOf(row: Row, start: number, end = row.plain.text.length): Flow {
  const text = row.plain.text.slice(start, end);
  return { text, from: text.split('').map((_, i) => ({ row, index: start + i })) };
}

export function joinFlows(...flows: Flow[]): Flow {
  const [first, ...rest] = flows as [Flow, ...Flow[]];
  return rest.reduce(
    (all, flow) => ({
      text: `${all.text}\n${flow.text}`,
      from: [...all.from, { row: undefined as unknown as Row, index: -1 }, ...flow.from],
    }),
    first,
  );
}

/** The parts of the printed lines behind a stretch of flowing text. */
export function partsOf(flow: Flow, start: number, end: number): LinePart[] {
  const ranges = new Map<Row, { first: number; last: number }>();
  for (let i = start; i < end; i++) {
    const from = flow.from[i];
    if (!from || from.index < 0) continue;
    const range = ranges.get(from.row);
    if (range) range.last = from.index;
    else ranges.set(from.row, { first: from.index, last: from.index });
  }
  return [...ranges].flatMap(([row, { first, last }]) => {
    const [from, to] = originalRange(row.plain, first, last + 1);
    const text = row.plain.original.slice(from, to);
    const lead = text.length - text.trimStart().length;
    const trimmed = text.trim();
    if (trimmed === '') return [];
    return [{ line: row.line, start: from + lead, end: from + lead + trimmed.length }];
  });
}

/** The text exactly as printed, with line breaks turned into spaces. */
export function printed(flow: Flow, start: number, end: number): string {
  const rows = new Map(
    flow.from.filter((from) => from.index >= 0).map(({ row }) => [row.line, row]),
  );
  return partsOf(flow, start, end)
    .map((part) => (rows.get(part.line) as Row).plain.original.slice(part.start, part.end))
    .join(' ')
    .replace(/\s+/g, ' ');
}
