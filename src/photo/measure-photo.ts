import { lettersFrom, type MeasuredGlyph } from '../core/measure/letters';
import { luminance } from '../core/measure/pixels';
import {
  around,
  inkIn,
  measureWords,
  type LineStrip,
  type MeasuredWord,
} from '../core/photo/letter-sizes';
import type { PhotoLine, PhotoWord } from '../core/photo/lines';
import {
  distance,
  mappingOf,
  type Mapping,
  type PhotoScale,
  type Point,
} from '../core/photo/scale';
import type { Letters, NetQuantity } from '../core/rules/types';

/** Dots for the height of a capital. Enough to see its edge to a fiftieth of its height. */
const DOTS_FOR_A_CAPITAL = 48;
/** How much of the photo around a line is looked at, as a share of the height of a capital. */
const ABOVE_AND_BELOW = 0.42;
/**
 * On 20 made-up photos with exact marks, the largest error was 8%. Marks by hand, the bend of a pack
 * and the lens add to it.
 */
const SHARE_OF_ERROR = 0.1;
const LEAST_ERROR_MM = 0.1;
/**
 * More error for print beside what was marked, for each time its own size away. The marks are a dot
 * or two off, and that grows with the distance. The printed card is small, so it matters there.
 */
const ERROR_WITH_DISTANCE = 0.015;

export interface PhotoMeasurer {
  /** Letter sizes of some words, in real millimetres. Needs a scale. */
  letters(line: PhotoLine, words: PhotoWord[]): MeasuredPart;
  contrast(line: PhotoLine): number | undefined;
  /** The space around some words, if nothing at all is printed in it. */
  clearSpace(line: PhotoLine, words: PhotoWord[], numeralMm: number): NetQuantity['clearSpace'];
}

export interface MeasuredPart {
  /** What the words say, also where nothing could be measured. */
  text: string;
  glyphs: MeasuredGlyph[];
  errorMm: number;
}

interface MeasuredLine {
  strip: LineStrip;
  words: MeasuredWord[];
  /** From a dot on the strip to the photo, also outside the strip. */
  toPhoto: (point: Point) => Point;
  photoDotMm: number;
  contrastRatio: number | undefined;
}

/** Measures on one photo. Places on it are in dots. Without a scale, only contrast can be measured. */
export function photoMeasurer(
  canvas: OffscreenCanvas,
  scale: PhotoScale | undefined,
): PhotoMeasurer {
  const mapping: Mapping = scale
    ? mappingOf(scale)
    : { toMm: (point) => point, toPhoto: (point) => point };
  const distanceTo = ({ box: [x, y, width, height] }: PhotoWord) => {
    if (scale?.kind !== 'flat') return 0;
    const [across, down] = mapping.toMm([x + width / 2, y + height / 2]);
    const beside = (share: number) => Math.max(0, -share, share - 1);
    return Math.hypot(beside(across / scale.widthMm), beside(down / scale.heightMm));
  };
  const known = new Map<PhotoLine, MeasuredLine | undefined>();
  const measured = (line: PhotoLine) => {
    if (!known.has(line)) known.set(line, measureLine(canvas, mapping, line));
    return known.get(line);
  };
  const own = (line: PhotoLine, words: PhotoWord[]) =>
    words.flatMap((word) => measured(line)?.words[line.words.indexOf(word)] ?? []);

  return {
    letters(line, words) {
      const glyphs = own(line, words).flatMap((word) => word.glyphs);
      const heights = glyphs.map(({ size }) => size?.heightMm ?? 0);
      const errorMm = Math.max(
        LEAST_ERROR_MM,
        (measured(line)?.photoDotMm ?? 0) * 0.75,
        Math.max(0, ...heights) *
          (SHARE_OF_ERROR + ERROR_WITH_DISTANCE * Math.max(0, ...words.map(distanceTo))),
      );
      const text = words.map(({ start, end }) => line.text.slice(start, end)).join(' ');
      return { text, glyphs, errorMm };
    },
    contrast: (line) => measured(line)?.contrastRatio,
    clearSpace(line, words, numeralMm) {
      const found = measured(line);
      const inks = own(line, words).flatMap(({ ink }) => ink ?? []);
      if (!found || inks.length < words.length) return undefined;
      const { mmPerDot } = found.strip;
      const spare = numeralMm * 0.2 + LEAST_ERROR_MM;
      const [across, down] = [2 * numeralMm + spare, numeralMm + spare];
      const text = around(inks);
      const [left, top] = [text.minX - across / mmPerDot, text.minY - down / mmPerDot];
      const area = cut(
        canvas,
        found.toPhoto,
        [left, top],
        Math.round(text.maxX - text.minX + (2 * across) / mmPerDot),
        Math.round(text.maxY - text.minY + (2 * down) / mmPerDot),
      );
      const ink = area && inkIn({ ...area, mmPerDot });
      if (!ink) return undefined;
      const edge = DOTS_FOR_A_CAPITAL * 0.12;
      const [x0, x1] = [text.minX - left - edge, text.maxX - left + edge];
      const [y0, y1] = [text.minY - top - edge, text.maxY - top + edge];
      const others = ink.isInk.reduce((total, isInk, i) => {
        const [x, y] = [i % area.width, Math.floor(i / area.width)];
        return total + (isInk === 1 && (x < x0 || x > x1 || y < y0 || y > y1) ? 1 : 0);
      }, 0);
      if (others > ink.isInk.length * 0.0005) return undefined;
      return { aboveMm: down, belowMm: down, leftMm: across, rightMm: across };
    },
  };
}

/**
 * Puts the letters of a detail together. A few clear letters are enough, because they share a size.
 * Digits may not: a price is often smaller than the word MRP, so they must have been measured too.
 */
export function lettersOf(parts: MeasuredPart[]): Letters {
  const glyphs = parts.flatMap((part) => part.glyphs);
  const isDigit = ({ text }: { text: string }) => /\d/.test(text);
  const isMissingDigits = parts.some(isDigit) && !glyphs.some(isDigit);
  if (isMissingDigits || glyphs.filter(({ text }) => /[\p{L}\d]/u.test(text)).length < 2) {
    return { state: 'unmeasurable', reason: 'photo-unclear' };
  }
  const letters = lettersFrom(glyphs);
  if (letters.state !== 'measured') return letters;
  return { ...letters, errorMm: Math.max(...parts.map(({ errorMm }) => errorMm)) };
}

function measureLine(
  canvas: OffscreenCanvas,
  { toMm, toPhoto }: Mapping,
  line: PhotoLine,
): MeasuredLine | undefined {
  // The middle of each end of each word, so that a bent or sloping line is made level.
  const places = line.words.map(({ box: [x, y, width, height] }) => {
    const middle = y + height / 2;
    const [start, end] = [toMm([x, middle]), toMm([x + width, middle])];
    const [top, foot] = [toMm([x + width / 2, y]), toMm([x + width / 2, y + height])];
    return { start, end, tall: distance(top, foot) };
  });
  const tall = [...places].sort((a, b) => a.tall - b.tall)[places.length >> 1]?.tall ?? 0;
  if (!(tall > 0)) return undefined;
  const mmPerDot = tall / DOTS_FOR_A_CAPITAL;
  const left = Math.min(...places.map(({ start }) => start[0])) - tall * 0.6;
  const right = Math.max(...places.map(({ end }) => end[0])) + tall * 0.6;
  const points = places.map(({ start, end }): Point => [
    (start[0] + end[0]) / 2,
    (start[1] + end[1]) / 2,
  ]);
  const heightAt = middleLine(points);

  const height = Math.round(DOTS_FOR_A_CAPITAL * (1 + 2 * ABOVE_AND_BELOW));
  const fromStrip = ([x, y]: Point): Point => {
    const xMm = left + x * mmPerDot;
    return toPhoto([xMm, heightAt(xMm) + (y - height / 2) * mmPerDot]);
  };
  const area = cut(canvas, fromStrip, [0, 0], Math.round((right - left) / mmPerDot), height);
  if (!area) return undefined;
  const strip: LineStrip = { ...area, mmPerDot };
  const ink = inkIn(strip);
  const dots = (mm: number) => (mm - left) / mmPerDot;
  const words = line.words.map(({ start, end }, i) => ({
    text: line.text.slice(start, end),
    left: dots((places[i] as (typeof places)[number]).start[0]),
    right: dots((places[i] as (typeof places)[number]).end[0]),
  }));
  const [a, b] = [fromStrip([0, height / 2]), fromStrip([strip.width, height / 2])];
  return {
    strip,
    words: ink ? measureWords(strip, ink, words) : words.map(() => ({ glyphs: [] })),
    toPhoto: fromStrip,
    photoDotMm: (strip.width * mmPerDot) / Math.max(1, distance(a, b)),
    contrastRatio: ink && contrastOf(ink.letters, ink.background),
  };
}

/** A straight line through the words, or the way from word to word when there are many. */
function middleLine(points: Point[]): (x: number) => number {
  const n = points.length;
  const [mx, my] = [0, 1].map((i) => points.reduce((sum, p) => sum + (p[i] as number), 0) / n) as [
    number,
    number,
  ];
  const spread = points.reduce((sum, [x]) => sum + (x - mx) ** 2, 0);
  const slope =
    spread > 0 ? points.reduce((sum, [x, y]) => sum + (x - mx) * (y - my), 0) / spread : 0;
  const straight = (x: number) => my + slope * (x - mx);
  if (n < 4) return straight;
  return (x) => {
    const next = points.findIndex(([px]) => px >= x);
    if (next === -1) return (points.at(-1) as Point)[1];
    if (next === 0) return (points[0] as Point)[1];
    const [[ax, ay], [bx, by]] = [points[next - 1] as Point, points[next] as Point];
    return ay + ((x - ax) / Math.max(1e-6, bx - ax)) * (by - ay);
  };
}

/** Cuts a level piece out of the photo. `undefined` when part of it lies outside the photo. */
function cut(
  canvas: OffscreenCanvas,
  toPhoto: (point: Point) => Point,
  [left, top]: Point,
  width: number,
  height: number,
): Omit<LineStrip, 'mmPerDot'> | undefined {
  if (width < 4 || height < 4 || width * height > 4_000_000) return undefined;
  // The line may bend, so its edge is followed and not only its corners.
  const edge = Array.from({ length: 17 }, (_, i) => left + (i * width) / 16).flatMap((x) => [
    toPhoto([x, top]),
    toPhoto([x, top + height]),
  ]);
  const x0 = Math.floor(Math.min(...edge.map(([x]) => x))) - 2;
  const y0 = Math.floor(Math.min(...edge.map(([, y]) => y))) - 2;
  const x1 = Math.ceil(Math.max(...edge.map(([x]) => x))) + 3;
  const y1 = Math.ceil(Math.max(...edge.map(([, y]) => y))) + 3;
  if (x0 < 0 || y0 < 0 || x1 > canvas.width || y1 > canvas.height) return undefined;
  const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
  const photo = context.getImageData(x0, y0, x1 - x0, y1 - y0);
  const lights = new Float32Array(photo.width * photo.height);
  for (let i = 0; i < lights.length; i++) {
    const [r, g, b] = [photo.data[i * 4], photo.data[i * 4 + 1], photo.data[i * 4 + 2]];
    // Seen brightness, in which the edge of a blurred letter is half way.
    lights[i] = luminance([r, g, b] as [number, number, number]) ** (1 / 2.2);
  }

  const light = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // A dot of the canvas covers the space from its number to the next one.
      const [px, py] = toPhoto([left + x + 0.5, top + y + 0.5]);
      const u = Math.min(photo.width - 2, Math.max(0, px - x0 - 0.5));
      const v = Math.min(photo.height - 2, Math.max(0, py - y0 - 0.5));
      const [column, row] = [Math.floor(u), Math.floor(v)];
      const at = (dx: number, dy: number) =>
        lights[(row + dy) * photo.width + column + dx] as number;
      const [across, down] = [u - column, v - row];
      light[y * width + x] =
        (at(0, 0) * (1 - across) + at(1, 0) * across) * (1 - down) +
        (at(0, 1) * (1 - across) + at(1, 1) * across) * down;
    }
  }
  return { light, width, height };
}

function contrastOf(letters: number, background: number): number {
  const [a, b] = [Math.max(0, letters) ** 2.2, background ** 2.2];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
