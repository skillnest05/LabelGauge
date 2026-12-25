/** How much darker than its surroundings a dot must be to count as ink, and to count as solid ink. */
const PAPER = 0.947;
const SOLID = 0.247;

/**
 * Turns a photo into dark letters on white, whatever the light. Each dot is compared with the
 * average around it, so shadows and slow changes of colour disappear. Changes the pixels in place.
 * `invert` finds light letters on a dark colour instead.
 */
export function evenLight(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  invert = false,
): void {
  const grey = greyOf(pixels, width, height);
  const sums = sumsOf(grey, width, height);
  const reach = Math.max(4, Math.round(Math.max(width, height) / 40));
  const across = width + 1;

  for (let y = 0; y < height; y++) {
    const top = Math.max(0, y - reach) * across;
    const bottom = Math.min(height, y + reach + 1) * across;
    const rows = (bottom - top) / across;
    for (let x = 0; x < width; x++) {
      const left = Math.max(0, x - reach);
      const right = Math.min(width, x + reach + 1);
      const sum = at(sums, bottom + right) - at(sums, top + right);
      const outside = at(sums, bottom + left) - at(sums, top + left);
      const average = (sum - outside) / (rows * (right - left)) + 1;
      const own = at(grey, y * width + x) + 1;
      const ratio = invert ? average / own : own / average;
      const shade = ((ratio - SOLID) / (PAPER - SOLID)) * 255;
      const i = (y * width + x) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = shade;
      pixels[i + 3] = 255;
    }
  }
}

const at = (list: ArrayLike<number>, index: number) => list[index] as number;

/** Brightness of each dot, averaged with its neighbours to calm camera noise. */
function greyOf(pixels: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const sharp = new Uint8ClampedArray(width * height);
  for (let i = 0; i < sharp.length; i++) {
    const p = i * 4;
    sharp[i] = 0.299 * at(pixels, p) + 0.587 * at(pixels, p + 1) + 0.114 * at(pixels, p + 2);
  }
  const calm = sharp.slice();
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      let sum = 0;
      for (const row of [i - width, i, i + width]) {
        sum += at(sharp, row - 1) + at(sharp, row) + at(sharp, row + 1);
      }
      calm[i] = sum / 9;
    }
  }
  return calm;
}

/** Running totals, so the average of any area takes four lookups. */
function sumsOf(grey: Uint8ClampedArray, width: number, height: number): Uint32Array {
  const across = width + 1;
  const sums = new Uint32Array(across * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += at(grey, y * width + x);
      sums[(y + 1) * across + x + 1] = at(sums, y * across + x + 1) + row;
    }
  }
  return sums;
}
