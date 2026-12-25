import { expect, it } from 'vitest';
import { evenLight } from '../../src/core/photo/light';

const [WIDTH, HEIGHT] = [200, 200];

/** A photo with a stroke five dots wide down the middle. `light` says how bright each dot is. */
function photo(paper: number, ink: number, light: (y: number) => number = () => 1) {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const shade = (x >= 98 && x < 103 ? ink : paper) * light(y);
      pixels.set([shade, shade, shade, 255], (y * WIDTH + x) * 4);
    }
  }
  return pixels;
}
const at = (pixels: Uint8ClampedArray, x: number, y: number) => pixels[(y * WIDTH + x) * 4];

it('makes paper white and ink dark in a shadow that covers half the photo', () => {
  const pixels = photo(220, 40, (y) => 1 - (0.6 * y) / HEIGHT);
  evenLight(pixels, WIDTH, HEIGHT);
  for (const y of [10, 100, 190]) {
    expect(at(pixels, 40, y)).toBe(255);
    expect(at(pixels, 100, y)).toBeLessThan(60);
  }
});

it('finds light letters on a dark colour when asked to', () => {
  const pixels = photo(60, 230);
  evenLight(pixels, WIDTH, HEIGHT, true);
  expect(at(pixels, 40, 100)).toBe(255);
  expect(at(pixels, 100, 100)).toBeLessThan(140);
});

it('leaves an empty photo white, also when it is black', () => {
  for (const shade of [0, 128, 255]) {
    const pixels = photo(shade, shade);
    evenLight(pixels, WIDTH, HEIGHT);
    expect(pixels.every((value) => value === 255)).toBe(true);
  }
});
