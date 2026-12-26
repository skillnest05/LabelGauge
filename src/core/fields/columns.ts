import type { CaptionKind } from './captions';
import { rightOf, type Row } from './layout';
import { readAmount, readDate, readMoney, readUnitPrice } from './values';

/** What the value of a caption has to look like. The price has to be sure, not just any number. */
const READS: Partial<Record<CaptionKind, (text: string) => unknown>> = {
  mrp: readMoney,
  unitPrice: (text) => readUnitPrice(text),
  netQuantity: (text) => readAmount(text),
  quantity: (text) => readAmount(text),
  madeOn: readSureDate,
  packedOn: readSureDate,
  importedOn: readSureDate,
};
/** "9.57" could be anything, but "9/27", "9.5.27" and "Sep 27" are dates. */
function readSureDate(text: string) {
  return /\d\s?[/-]\s?\d|\d\.\d+\.\d|\p{L}{3}/u.test(text) ? readDate(text) : undefined;
}

const IS_LAST_DATE = /^(?:exp|use|best)/i;

interface Entry {
  row: Row;
  read: (text: string) => unknown;
}

/**
 * On a photo of a curved pack, a column of values can sit higher or lower than its captions, so that
 * each value is level with the wrong caption. Compares the two columns as a whole, and gives the
 * value of each caption when they fit better after moving one of them.
 */
export function movedValues(rows: Row[]): Map<Row, Row> {
  const pairs = new Map<Row, Row>();
  for (const column of captionColumns(rows)) {
    const options = column.map((entry) => ({ row: entry.row, values: valuesBeside(entry, rows) }));
    const matchesAt = (move: number, reach: number) =>
      options.flatMap(({ row, values }): [Row, Row][] => {
        const value = values.find(
          (other) => Math.abs(other.baseline - row.baseline - move) < row.size * reach,
        );
        return value ? [[row, value]] : [];
      });
    const level = matchesAt(0, 0.35);
    const best = options
      .flatMap(({ row, values }) => values.map((value) => value.baseline - row.baseline))
      .map((move) => ({ move, matches: matchesAt(move, 0.4) }))
      .sort(
        (a, b) => b.matches.length - a.matches.length || Math.abs(a.move) - Math.abs(b.move),
      )[0];
    // Two values can fit by chance, but hardly ever better than where they are.
    if (!best || best.matches.length < 2 || best.matches.length <= level.length) continue;
    for (const [caption, value] of best.matches) {
      if (rightOf(caption, rows) !== value) pairs.set(caption, value);
    }
  }
  return pairs;
}

/** Captions below each other that have no value on their own line. */
function captionColumns(rows: Row[]): Entry[][] {
  const entries = rows
    .flatMap((row): Entry[] => {
      const caption = row.captions.findLast(({ isFirstHalf }) => !isFirstHalf);
      if (!caption) return [];
      const text = row.plain.text;
      const isLastDate = IS_LAST_DATE.test(text.slice(caption.start, caption.end));
      const read = isLastDate ? readSureDate : READS[caption.kind];
      return read && !read(text.slice(caption.end)) ? [{ row, read }] : [];
    })
    .sort((a, b) => a.row.baseline - b.row.baseline);
  const columns: Entry[][] = [];
  for (const entry of entries) {
    const home = columns.find((column) => {
      const { row } = column.at(-1) as Entry;
      return (
        row.group === entry.row.group &&
        Math.abs(row.left - entry.row.left) < row.size * 1.5 &&
        entry.row.baseline - row.baseline < row.size * 5
      );
    });
    if (home) home.push(entry);
    else columns.push([entry]);
  }
  return columns.filter((column) => column.length > 1);
}

/** Lines to the right that could be the value, nearest first. */
function valuesBeside({ row, read }: Entry, rows: Row[]): Row[] {
  return rows
    .filter(
      (other) =>
        other.group === row.group &&
        other.captions.length === 0 &&
        other.left > row.right - row.size * 0.5 &&
        other.left - row.right < row.size * 25 &&
        Math.abs(other.baseline - row.baseline) < row.size * 2.5 &&
        read(other.plain.text),
    )
    .sort((a, b) => a.left - b.left);
}
