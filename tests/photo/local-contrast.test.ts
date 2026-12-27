import { describe, expect, it } from 'vitest';
import { stretchContrast } from '../../src/core/photo/local-contrast';

/** A grey picture whose dots are as light as `light` says. */
function picture(width: number, height: number, light: (x: number, y: number) => number) {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let i = 0; i < width * height; i++) {
    data.fill(light(i % width, Math.floor(i / width)), i * 4, i * 4 + 3);
  }
  return data;
}

describe('stretchContrast', () => {
  it('makes faint stripes clear, on a dark part and on a light part alike', () => {
    const faint = (x: number) => (x < 64 ? 40 : 200) + (x % 4 < 2 ? 0 : 20);
    const data = picture(128, 32, faint);
    stretchContrast(data, 128, 32, 32);
    const at = (x: number) => data[(16 * 128 + x) * 4] as number;
    for (const x of [16, 112]) expect(at(x + 2) - at(x)).toBeGreaterThan(200);
  });

  it('does not blow up the noise of an empty part', () => {
    const data = picture(64, 64, (x, y) => 128 + ((x + y) % 2) * 2);
    stretchContrast(data, 64, 64, 32);
    const values = Array.from({ length: 64 * 64 }, (_, i) => data[i * 4] as number);
    expect(Math.max(...values) - Math.min(...values)).toBeLessThan(40);
  });

  it('is not led by a few dots of glare, and keeps what is see-through as it was', () => {
    const data = picture(40, 40, (x, y) => (x === 0 && y < 4 ? 255 : x % 4 < 2 ? 60 : 90));
    data[3] = 7;
    stretchContrast(data, 40, 40, 40);
    expect(data[(20 * 40 + 22) * 4]).toBeGreaterThan(240);
    expect(data[3]).toBe(7);
  });
});
