/** A word as the text reader gives it. Places are in pixels from the top left of the photo. */
export interface ReadWord {
  text: string;
  /** How sure the reader is, from 0 to 100. */
  confidence: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
  /** The reader saw a space before this word, however narrow it is. */
  isAfterSpace?: boolean;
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
  const pieces = found.flatMap((line): Piece[] => {
    const words = withoutEdgeSigns(line.words);
    return words.length === 0
      ? []
      : [{ words, size: sizeOf(words), y: heightAt(line.baseline, words) }];
  });
  return joinPieces(pieces)
    .map((piece) => ({ ...piece, words: withoutUnclearSigns(withoutEdgeSigns(piece.words)) }))
    .flatMap((piece) =>
      splitAtGaps(piece.words, piece.size)
        .filter(isText)
        .map((words) => ({ ...piece, words })),
    )
    .map(toLine);
}

/**
 * Leaves out signs that are more likely to be noise. A doubtful word with letters or digits stays, so
 * that the user is asked about it. A dash can matter as well, so the words beside it become doubtful.
 */
function withoutUnclearSigns(words: ReadWord[]): ReadWord[] {
  const isUnclear = (word?: ReadWord) =>
    word !== undefined && !/[\p{L}\p{N}]/u.test(word.text) && word.confidence < LEAST_CONFIDENCE;
  return words.flatMap((word, i) => {
    if (isUnclear(word)) return [];
    const isBeside = isUnclear(words[i - 1]) || isUnclear(words[i + 1]);
    return [isBeside ? { ...word, confidence: Math.min(word.confidence, SURE - 1) } : word];
  });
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

/** Joins pieces of one line: side by side, or with words of one in the gaps of the other. */
function joinPieces(pieces: Piece[]): Piece[] {
  let joined = [...pieces].sort((a, b) => b.words.length - a.words.length);
  for (let before = 0; joined.length !== before;) {
    before = joined.length;
    joined = joined.reduce<Piece[]>((homes, piece) => {
      const home = homes.find((other) => isOneLine(other, piece));
      if (!home) return [...homes, piece];
      const words = [...home.words, ...piece.words].sort((a, b) => a.bbox.x0 - b.bbox.x0);
      return homes.map((other) => (other === home ? { ...home, words } : other));
    }, []);
  }
  return joined.sort((a, b) => a.y - b.y);
}

function isOneLine(line: Piece, piece: Piece): boolean {
  const size = Math.max(piece.size, line.size);
  const gap = Math.max(
    left(piece.words) - right(line.words),
    left(line.words) - right(piece.words),
  );
  return (
    Math.abs(footNear(line, piece) - piece.y) < size * 0.4 &&
    gap < size * 0.7 &&
    Math.min(piece.size, line.size) > size * 0.55
  );
}

/** The foot of a line close to another piece, because lines may still slope a little. */
function footNear(line: Piece, piece: Piece): number {
  const middle = (left(piece.words) + right(piece.words)) / 2;
  const distance = ({ bbox }: ReadWord) => Math.abs((bbox.x0 + bbox.x1) / 2 - middle);
  const near = [...line.words]
    .filter(({ text }) => !HANGS.test(text))
    .sort((a, b) => distance(a) - distance(b))
    .slice(0, 3);
  return median(near.map(({ bbox }) => bbox.y1)) ?? line.y;
}

/** Letters that hang below the line. */
const HANGS = /[gjpqyQJ,;()|/@]/;

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** The reader sometimes takes ₹ for another currency sign, or for a letter. */
const NOT_RUPEES = /(^|[^\p{L}\p{N}])[%?FTRXE{](?=\d+\.\d{2}(?!\d)|\d{2,}\.$)/u;

function withRupees({ text, confidence }: ReadWord): Pick<ReadWord, 'text' | 'confidence'> {
  // A thin letter next to a bracket is easily lost, as in "(ncl. of all taxes)".
  if (/^(?:\(?ncl|\(ind)(?!\p{L})/iu.test(text)) {
    return { text: text.replace(/ncl|ind/i, 'incl'), confidence: Math.min(confidence, SURE - 1) };
  }
  if (!NOT_RUPEES.test(text)) return { text: text.replace(/[¥£€]/g, '₹'), confidence };
  // Only a likely guess, so the user is asked about it.
  return { text: text.replace(NOT_RUPEES, '$1₹'), confidence: Math.min(confidence, SURE - 1) };
}

function toLine({ words, size, y }: Piece): PhotoLine {
  let text = '';
  let end = Number.NEGATIVE_INFINITY;
  const placed = words.map((word): PhotoWord => {
    const { x0, y0, x1, y1 } = word.bbox;
    // Two halves of one word touch each other.
    if (text !== '' && (word.isAfterSpace || x0 - end > size * 0.1)) text += ' ';
    end = x1;
    const start = text.length;
    const { text: read, confidence } = withRupees(word);
    text += read;
    return {
      start,
      end: text.length,
      confidence,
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

/** A price, a date or an amount. It is worth asking about, however unclear it is. */
const IS_VALUE =
  /\d\.\d{2}(?!\d)|(?<!\d)\d{1,2}[/-](?:20)?\d{2}(?!\d)|\d(?:g|ml|kg)$|\d{10}|^m\.?r\.?p/i;

/** One clear word is enough to keep a line, because the price next to it may be the unclear part. */
const isText = (words: ReadWord[]) =>
  words.some(({ text }) => /[\p{L}\p{N}]{2}|\d/u.test(text)) &&
  (certainty({ words }) >= 45 ||
    words.some(({ text, confidence }) => confidence >= SURE && /\p{L}{3}/u.test(text)) ||
    words.some(({ text }) => IS_VALUE.test(text)));

function certainty({ words }: Pick<ReadLine, 'words'>): number {
  const letters = sum(words.map(({ text }) => text.length));
  return letters === 0
    ? 0
    : sum(words.map(({ text, confidence }) => confidence * text.length)) / letters;
}

function median(values: number[]): number | undefined {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
}
