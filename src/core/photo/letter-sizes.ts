import type { MeasuredGlyph } from '../measure/letters';
import { findShapes, joinParts, type Shape } from '../measure/pixels';

/** A line of text cut out of a photo and made level. */
export interface LineStrip {
  /** How bright each dot is, from 0 to 1. */
  light: Float32Array;
  width: number;
  height: number;
  mmPerDot: number;
}

/** A word of the line, with the place where the text reader saw it, in dots. */
export interface StripWord {
  text: string;
  left: number;
  right: number;
}

export interface MeasuredWord {
  /** Empty when the shapes do not match the letters one to one. */
  glyphs: MeasuredGlyph[];
  /** Where the ink of the word is, in dots. */
  ink?: Shape;
}

export interface Ink {
  isInk: Uint8Array;
  /** How bright the letters and the background are, from 0 to 1. */
  letters: number;
  background: number;
}

/** Below this difference in brightness, letters cannot be told from noise. */
const LEAST_DIFFERENCE = 0.12;
/** Even an x is taller than this share of the strip. A smaller patch is only part of a letter. */
const LEAST_LETTER = 0.2;

/**
 * Tells letters from background. The light may change along the line, because of a shadow, so each
 * part of the line has its own background. The edge of a letter is half way between the two, which
 * stays in place when the photo is a little blurred.
 */
export function inkIn({ light, width, height }: LineStrip): Ink | undefined {
  const reach = height * 2;
  const columns = Math.max(1, Math.round(width / reach));
  const levels = Array.from({ length: columns }, (_, i) => {
    const [from, to] = [Math.floor((i * width) / columns), Math.floor(((i + 1) * width) / columns)];
    const values: number[] = [];
    for (let y = 0; y < height; y += 2) {
      for (let x = from; x < to; x += 2) values.push(light[y * width + x] as number);
    }
    return median(values);
  });
  const backgroundAt = (x: number) => {
    const at = Math.min(columns - 1, Math.max(0, ((x + 0.5) / width) * columns - 0.5));
    const [before, after] = [Math.floor(at), Math.ceil(at)];
    const share = at - before;
    return (levels[before] as number) * (1 - share) + (levels[after] as number) * share;
  };

  // Compared with the background, so a shadow does not count as ink.
  const change = new Float32Array(light.length);
  for (let i = 0; i < light.length; i++) {
    change[i] = (light[i] as number) / Math.max(0.02, backgroundAt(i % width)) - 1;
  }
  const sorted = [...change].sort((a, b) => a - b);
  const at = (part: number) => sorted[Math.round(part * (sorted.length - 1))] as number;
  const [dark, bright] = [at(0.02), at(0.98)];
  const isDark = -dark > bright;
  const strongest = isDark ? -dark : bright;
  if (strongest < LEAST_DIFFERENCE) return undefined;

  // Thin strokes never reach full colour in a blurred photo. The thickest parts of the letters do.
  const full = isDark ? -at(0.005) : at(0.995);
  const isInk = new Uint8Array(light.length);
  for (let i = 0; i < change.length; i++) {
    const amount = isDark ? -(change[i] as number) : (change[i] as number);
    if (amount > full / 2) isInk[i] = 1;
  }
  const background = median(levels);
  return { isInk, background, letters: background * (1 + (isDark ? -full : full)) };
}

/**
 * Measures each word of a line. The reader's places are only close, so words are separated at the
 * widest gap near each border. A word counts only when it has exactly one shape for each letter.
 */
export function measureWords(strip: LineStrip, ink: Ink, words: StripWord[]): MeasuredWord[] {
  const { width, height, mmPerDot } = strip;
  const isLetter = (shape: Shape) => {
    const [across, down] = [shape.maxX - shape.minX + 1, shape.maxY - shape.minY + 1];
    const middle = (shape.minY + shape.maxY) / 2 / height;
    // Leaves out specks, and parts of the lines above and below.
    const isCut = (shape.minY === 0 || shape.maxY === height - 1) && down < height * 0.45;
    return Math.max(across, down) > height * 0.05 && !isCut && middle > 0.14 && middle < 0.9;
  };
  const patches = findShapes(ink.isInk, width).filter(isLetter);
  const ways = [0.5, 0.25, 0.05].map((overlap) => joinParts(patches, overlap));
  const borders = (shapes: Shape[]) =>
    words.slice(1).map((word, i) => {
      const expected = ((words[i] as StripWord).right + word.left) / 2;
      const gaps = shapes.slice(1).map((shape, j) => {
        const before = (shapes[j] as Shape).maxX;
        const middle = (before + shape.minX) / 2;
        return { middle, size: shape.minX - before - Math.abs(middle - expected) * 0.35 };
      });
      const near = gaps.filter(({ middle }) => Math.abs(middle - expected) < height * 0.8);
      return near.sort((a, b) => b.size - a.size)[0]?.middle ?? expected;
    });

  return words.map(({ text, left, right }, i) => {
    const letters = [...text.normalize('NFC')];
    for (const shapes of ways) {
      const all = borders(shapes);
      const from = all[i - 1] ?? left - height * 0.35;
      const to = all[i] ?? right + height * 0.35;
      const own = shapes.filter((shape) => {
        const middle = (shape.minX + shape.maxX) / 2;
        return middle > from && middle < to;
      });
      // The reader often leaves out the rupee sign in front of a price.
      if (own.length === letters.length + 1 && /^\d/.test(text)) own.shift();
      const isWhole = own.every(
        (shape, j) =>
          !/[\p{L}\d]/u.test(letters[j] ?? '') ||
          shape.maxY - shape.minY + 1 > height * LEAST_LETTER,
      );
      if (own.length !== letters.length || !isWhole) continue;
      const sizes = own.map((shape) => ({
        widthMm: (shape.maxX - shape.minX + 1) * mmPerDot,
        heightMm: (shape.maxY - shape.minY + 1) * mmPerDot,
      }));
      return {
        glyphs: letters.map((letter, j) => ({
          text: letter,
          size: {
            ...(sizes[j] as (typeof sizes)[number]),
            heightMm: evenHeight(letters, sizes, j),
          },
        })),
        ink: around(own),
      };
    }
    return { glyphs: [] };
  });
}

/**
 * Digits of one word have one height, and so have its capitals. The middle one is used, because a
 * smudge or shine can change a single letter.
 */
function evenHeight(letters: string[], sizes: { heightMm: number }[], index: number): number {
  const kind = [/^\d$/, /^\p{Lu}$/u].find((pattern) => pattern.test(letters[index] as string));
  const own = sizes[index]?.heightMm ?? 0;
  if (!kind) return own;
  return median(
    sizes.flatMap(({ heightMm }, i) => (kind.test(letters[i] as string) ? [heightMm] : [])),
  );
}

export function around(shapes: Shape[]): Shape {
  return {
    minX: Math.min(...shapes.map(({ minX }) => minX)),
    maxX: Math.max(...shapes.map(({ maxX }) => maxX)),
    minY: Math.min(...shapes.map(({ minY }) => minY)),
    maxY: Math.max(...shapes.map(({ maxY }) => maxY)),
  };
}

function median(values: number[]): number {
  return [...values].sort((a, b) => a - b)[values.length >> 1] ?? 0;
}
