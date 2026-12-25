/** A word as the text reader gives it. Places are in pixels from the top left of the photo. */
export interface ReadWord {
  text: string;
  /** How sure the reader is, from 0 to 100. */
  confidence: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}

export interface ReadLine {
  words: ReadWord[];
  baseline: { x0: number; y0: number; x1: number; y1: number };
}

/** A word and its place in the text of its line. */
export interface PhotoWord {
  start: number;
  end: number;
  confidence: number;
  box: [x: number, y: number, width: number, height: number];
}

/** A line of text in a photo that has been straightened. */
export interface PhotoLine {
  text: string;
  words: PhotoWord[];
  /** Where the baseline starts. */
  start: [x: number, y: number];
  length: number;
  /** Close to the font size. */
  size: number;
}

/** Below this, a sign without letters or digits is more likely to be part of a picture. */
const LEAST_CONFIDENCE = 35;
/** Below this, the user is asked to look. */
export const SURE = 80;

/**
 * Turns what the reader found into lines that the label finder understands. Leaves out noise, joins
 * lines that were cut in two and splits a line where a wide gap shows a new column.
 */
export function toPhotoLines(found: ReadLine[]): PhotoLine[] {
  const pieces = found.flatMap(({ words, baseline }): Piece[] => {
    const kept = withoutEdgeSigns(words).filter(
      // A doubtful word with letters or digits stays, so that the user is asked about it.
      ({ text, confidence }) => /[\p{L}\p{N}]/u.test(text) || confidence >= LEAST_CONFIDENCE,
    );
    const size = sizeOf(kept);
    return splitAtGaps(kept, size)
      .filter(isText)
      .map((group) => ({ words: group, size, y: heightAt(baseline, group) }));
  });
  return joinPieces(pieces).map(toLine);
}

/** Frames and borders often read as a sign at the start or end of a line. */
function withoutEdgeSigns(words: ReadWord[]): ReadWord[] {
  const isWord = ({ text }: ReadWord) => /[\p{L}\p{N}₹¥£€]/u.test(text);
  return words.slice(words.findIndex(isWord), words.findLastIndex(isWord) + 1);
}

/** Part of a line, or all of it. `y` is its baseline. */
interface Piece {
  words: ReadWord[];
  size: number;
  y: number;
}

function heightAt({ x0, y0, x1, y1 }: ReadLine['baseline'], words: ReadWord[]): number {
  const middle = (left(words) + right(words)) / 2;
  return x1 === x0 ? y0 : y0 + ((middle - x0) * (y1 - y0)) / (x1 - x0);
}

const left = (words: ReadWord[]) => (words[0] as ReadWord).bbox.x0;
const right = (words: ReadWord[]) => (words.at(-1) as ReadWord).bbox.x1;

/** Joins pieces that stand side by side on one line, with no more than a space between them. */
function joinPieces(pieces: Piece[]): Piece[] {
  const joined: Piece[] = [];
  for (const piece of [...pieces].sort((a, b) => left(a.words) - left(b.words))) {
    const size = (other: Piece) => Math.max(piece.size, other.size);
    const before = joined.find((other) => {
      const gap = left(piece.words) - right(other.words);
      return (
        Math.abs(other.y - piece.y) < size(other) * 0.3 &&
        gap > size(other) * -0.3 &&
        gap < size(other) * 0.7 &&
        Math.min(piece.size, other.size) > size(other) * 0.7
      );
    });
    if (before) before.words = [...before.words, ...piece.words];
    else joined.push({ ...piece });
  }
  return joined.sort((a, b) => a.y - b.y);
}

/**
 * How the lines slope: `slope` at the top of the photo, and how much it changes per dot further
 * down. Lines of a pack that is held at an angle are not parallel.
 */
export interface Slant {
  slope: number;
  change: number;
}

/** Works out the slant from the baselines. `middle` is the middle of the photo from left to right. */
export function slantOf(lines: ReadLine[], middle: number): Slant {
  const points = lines
    .filter(({ words }) => words.length >= 2 && certainty({ words }) >= 60)
    .map(({ words, baseline: { x0, y0, x1, y1 } }) => {
      const slope = x1 === x0 ? 0 : (y1 - y0) / (x1 - x0);
      return { slope, y: y0 + (middle - x0) * slope, weight: right(words) - left(words) };
    });
  const usual = median(points.map(({ slope }) => slope)) ?? 0;
  // A line far off the usual slope was misread, or is meant to be slanted.
  const near = points.filter(({ slope }) => Math.abs(slope - usual) < 0.06);
  const total = sum(near.map(({ weight }) => weight));
  if (near.length < 4) return { slope: usual, change: 0 };
  const meanY = sum(near.map(({ y, weight }) => y * weight)) / total;
  const mean = sum(near.map(({ slope, weight }) => slope * weight)) / total;
  const spread = sum(near.map(({ y, weight }) => weight * (y - meanY) ** 2));
  const together = sum(near.map(({ y, slope, weight }) => weight * (y - meanY) * (slope - mean)));
  const change = spread === 0 ? 0 : together / spread;
  return { slope: mean - change * meanY, change };
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/**
 * Adds lines from a second reading, such as one for light letters on a dark colour. A line in the
 * same place as one we already have is left out.
 */
export function addLines(lines: ReadLine[], more: ReadLine[]): ReadLine[] {
  const areas = lines.filter((line) => certainty(line) >= 50).map(areaOf);
  const isNew = (line: ReadLine) => {
    const [x0, y0, x1, y1] = areaOf(line);
    const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2];
    return !areas.some((area) => x > area[0] && x < area[2] && y > area[1] && y < area[3]);
  };
  return [...lines, ...more.filter((line) => certainty(line) >= 60 && isNew(line))];
}

/** How much clear text was found. Upside-down or sideways photos score close to zero. */
export function clearLetters(lines: ReadLine[]): number {
  return lines
    .flatMap((line) => line.words)
    .filter(({ text, confidence }) => confidence >= SURE && /^[\p{L}\p{N}.,:/-]{2,}$/u.test(text))
    .reduce((total, { text }) => total + text.length, 0);
}

/** The reader has never seen ₹ and takes it for another currency sign. */
const withRupees = (text: string) => text.replace(/[¥£€]/g, '₹');

function toLine({ words, size, y }: Piece): PhotoLine {
  let text = '';
  let end = Number.NEGATIVE_INFINITY;
  const placed = words.map((word): PhotoWord => {
    const { x0, y0, x1, y1 } = word.bbox;
    // Two halves of one word touch each other.
    if (text !== '' && x0 - end > size * 0.1) text += ' ';
    end = x1;
    const start = text.length;
    text += withRupees(word.text);
    return {
      start,
      end: text.length,
      confidence: word.confidence,
      box: [x0, y0, x1 - x0, y1 - y0],
    };
  });
  return { text, words: placed, start: [left(words), y], length: right(words) - left(words), size };
}

/** Tall letters and digits are about 0.72 of the font size in most fonts. */
function sizeOf(words: ReadWord[]): number {
  const heights = words
    // Letters that hang below the line would make it look larger.
    .filter(({ text }) => /[A-Z0-9bdfhklt]/.test(text) && !/[gjpqy(),;|/@]/.test(text))
    .map(({ bbox }) => bbox.y1 - bbox.y0);
  const all = words.map(({ bbox }) => (bbox.y1 - bbox.y0) * 0.8);
  return (median(heights) ?? median(all) ?? 0) / 0.72;
}

function splitAtGaps(words: ReadWord[], size: number): ReadWord[][] {
  const groups: ReadWord[][] = [];
  for (const word of words) {
    const last = groups.at(-1);
    const before = last?.at(-1);
    if (last && before && word.bbox.x0 - before.bbox.x1 < size * 1.6) last.push(word);
    else groups.push([word]);
  }
  return groups;
}

/** One clear word is enough to keep a line, because the price next to it may be the unclear part. */
const isText = (words: ReadWord[]) =>
  words.some(({ text }) => /[\p{L}\p{N}]{2}|\d/u.test(text)) &&
  (certainty({ words }) >= 50 ||
    words.some(({ text, confidence }) => confidence >= SURE && /\p{L}{3}/u.test(text)));

function certainty({ words }: Pick<ReadLine, 'words'>): number {
  const letters = sum(words.map(({ text }) => text.length));
  return letters === 0
    ? 0
    : sum(words.map(({ text, confidence }) => confidence * text.length)) / letters;
}

function areaOf({ words }: ReadLine): [number, number, number, number] {
  const boxes = words.map(({ bbox }) => bbox);
  return [
    Math.min(...boxes.map((box) => box.x0)),
    Math.min(...boxes.map((box) => box.y0)),
    Math.max(...boxes.map((box) => box.x1)),
    Math.max(...boxes.map((box) => box.y1)),
  ];
}

function median(values: number[]): number | undefined {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
}
