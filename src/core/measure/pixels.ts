import type { Letters } from '../rules/types';
import { lettersFrom, type MeasuredGlyph } from './letters';

/** Red, green, blue and opacity for each pixel, as a canvas gives them. */
export interface Pixels {
  data: ArrayLike<number>;
  width: number;
  height: number;
}

export type Colour = [red: number, green: number, blue: number];

const LINEAR = Array.from({ length: 256 }, (_, value) => {
  const part = value / 255;
  return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
});

const linear = (value: number) => LINEAR[value] as number;

/** Brightness of a colour as WCAG defines it, from 0 to 1. */
export function luminance([red, green, blue]: Colour): number {
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
}

export function colourAt({ data }: Pixels, index: number): Colour {
  const at = index * 4;
  return [data[at], data[at + 1], data[at + 2]] as Colour;
}

/**
 * The lowest contrast between a letter and what surrounds it, given the brightness of each pixel.
 * Leaves out the most extreme 5% on each side, so stray pixels do not decide it.
 */
export function lowestContrast(letter: number[], around: number[]): number | undefined {
  if (letter.length === 0 || around.length === 0) return undefined;
  const range = (values: number[]) => {
    const sorted = [...values].sort((a, b) => a - b);
    const at = (part: number) => sorted[Math.round(part * (sorted.length - 1))] as number;
    return { low: at(0.05), high: at(0.95) };
  };
  const a = range(letter);
  const b = range(around);
  if (a.low > b.high) return (a.low + 0.05) / (b.high + 0.05);
  if (b.low > a.high) return (b.low + 0.05) / (a.high + 0.05);
  return 1;
}

export interface Shape {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** Marks pixels that are nearer to the ink colour than to the background. */
function findInk(
  pixels: Pixels,
): { isInk: Uint8Array; contrastRatio: number | undefined } | undefined {
  const { width, height } = pixels;
  const edge: Colour[] = [];
  for (let x = 0; x < width; x++) {
    edge.push(colourAt(pixels, x), colourAt(pixels, (height - 1) * width + x));
  }
  for (let y = 0; y < height; y++) {
    edge.push(colourAt(pixels, y * width), colourAt(pixels, y * width + width - 1));
  }
  const middle = (part: 0 | 1 | 2) =>
    edge.map((colour) => colour[part]).sort((a, b) => a - b)[edge.length >> 1] as number;
  const background: Colour = [middle(0), middle(1), middle(2)];

  const distance = (colour: Colour) =>
    Math.hypot(colour[0] - background[0], colour[1] - background[1], colour[2] - background[2]);
  // Anything but a plain background makes the shapes unreliable.
  if (edge.some((colour) => distance(colour) > 12)) return undefined;

  let ink = background;
  for (let i = 0; i < width * height; i++) {
    const colour = colourAt(pixels, i);
    if (distance(colour) > distance(ink)) ink = colour;
  }
  const full = distance(ink);
  if (full < 24) return undefined;

  const isInk = new Uint8Array(width * height);
  for (let i = 0; i < isInk.length; i++) {
    if (distance(colourAt(pixels, i)) > full / 2) isInk[i] = 1;
  }
  const contrastRatio = lowestContrast([luminance(ink)], [luminance(background)]);
  return { isInk, contrastRatio };
}

/** Finds each separate patch of ink. */
export function findShapes(isInk: Uint8Array, width: number): Shape[] {
  const left = isInk.slice();
  const height = left.length / width;
  const shapes: Shape[] = [];

  for (let start = 0; start < left.length; start++) {
    if (left[start] !== 1) continue;
    const shape: Shape = { minX: width, maxX: -1, minY: height, maxY: -1 };
    const waiting = [start];
    left[start] = 0;
    for (let index = waiting.pop(); index !== undefined; index = waiting.pop()) {
      const x = index % width;
      const y = (index - x) / width;
      shape.minX = Math.min(shape.minX, x);
      shape.maxX = Math.max(shape.maxX, x);
      shape.minY = Math.min(shape.minY, y);
      shape.maxY = Math.max(shape.maxY, y);
      for (const [nx, ny] of [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ] as const) {
        const next = ny * width + nx;
        if (nx >= 0 && nx < width && left[next] === 1) {
          left[next] = 0;
          waiting.push(next);
        }
      }
    }
    shapes.push(shape);
  }
  return shapes;
}

/** Joins patches that sit above each other, such as the dot and stem of an i. */
export function joinParts(shapes: Shape[], minimumOverlap: number): Shape[] {
  const joined: Shape[] = [];
  for (const shape of [...shapes].sort((a, b) => a.minX - b.minX)) {
    const last = joined.at(-1);
    const shared = last ? Math.min(last.maxX, shape.maxX) - shape.minX + 1 : 0;
    const narrower = last
      ? Math.min(last.maxX - last.minX, shape.maxX - shape.minX) + 1
      : Number.POSITIVE_INFINITY;
    if (last && shared > minimumOverlap * narrower) {
      last.maxX = Math.max(last.maxX, shape.maxX);
      last.minY = Math.min(last.minY, shape.minY);
      last.maxY = Math.max(last.maxY, shape.maxY);
    } else {
      joined.push({ ...shape });
    }
  }
  return joined;
}

/**
 * Measures one line of text that was turned into shapes. `text` says what the line reads.
 * It gives sizes only when there is exactly one shape for each letter.
 */
export function lettersFromPixels(
  pixels: Pixels,
  text: string,
  mmPerPixel: number,
): { letters: Letters; contrastRatio?: number | undefined } {
  const unmeasurable: Letters = { state: 'unmeasurable', reason: 'unknown-letters' };
  const ink = findInk(pixels);
  if (!ink) return { letters: unmeasurable };

  const { contrastRatio } = ink;
  const characters = [...text.normalize('NFC')].filter((character) => character.trim() !== '');
  // Specks under a tenth of a millimetre are not letters or dots.
  const isSpeck = (shape: Shape) =>
    Math.max(shape.maxX - shape.minX, shape.maxY - shape.minY) * mmPerPixel < 0.1;
  const patches = findShapes(ink.isInk, pixels.width).filter((shape) => !isSpeck(shape));

  // Close letters can overlap a little, so start with parts that clearly belong together.
  const shapes = [0.5, 0.25, 0]
    .map((overlap) => joinParts(patches, overlap))
    .find((joined) => joined.length === characters.length);
  if (!shapes) return { letters: unmeasurable, contrastRatio };

  const glyphs = shapes.map((shape, i): MeasuredGlyph => ({
    text: characters[i] as string,
    size: {
      heightMm: (shape.maxY - shape.minY + 1) * mmPerPixel,
      widthMm: (shape.maxX - shape.minX + 1) * mmPerPixel,
    },
  }));
  return { letters: lettersFrom(glyphs), contrastRatio };
}

/**
 * Whether anything but one plain colour is drawn outside the text. `text` holds the box around each
 * line of text as [x, y, width, height] in pixels.
 */
export function hasOtherInk(
  pixels: Pixels,
  text: [x: number, y: number, width: number, height: number][],
): boolean {
  const { width, height } = pixels;
  // Letters blur a little past their box.
  const isText = (x: number, y: number) =>
    text.some(([tx, ty, w, h]) => x >= tx - 2 && x <= tx + w + 2 && y >= ty - 2 && y <= ty + h + 2);
  const colours: Colour[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!isText(x, y)) colours.push(colourAt(pixels, y * width + x));
    }
  }
  if (colours.length === 0) return false;

  const middle = (part: 0 | 1 | 2) =>
    colours.map((colour) => colour[part]).sort((a, b) => a - b)[colours.length >> 1] as number;
  const background: Colour = [middle(0), middle(1), middle(2)];
  const different = colours.filter(
    (colour) =>
      Math.hypot(colour[0] - background[0], colour[1] - background[1], colour[2] - background[2]) >
      48,
  );
  // A handful of pixels can be a rounding effect at the edge of the area.
  return different.length > Math.max(4, colours.length * 0.001);
}
