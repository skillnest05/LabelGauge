import { describe, expect, it } from 'vitest';
import {
  gaugeSizeOf,
  isOnCard,
  scaleFromCard,
  type Corners,
} from '../../src/core/photo/gauge-card';
import { mappingOf, type Point } from '../../src/core/photo/scale';

/** A square of 30 mm on a photo with 10 dots for a millimetre, turned by some degrees. */
function square(degrees: number): Corners {
  const angle = (degrees * Math.PI) / 180;
  const at = (x: number, y: number): Point => [
    1000 + (x * Math.cos(angle) - y * Math.sin(angle)) * 150,
    1000 + (x * Math.sin(angle) + y * Math.cos(angle)) * 150,
  ];
  return [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];
}

describe('the printed card', () => {
  it('is known by its code, and no other QR code is', () => {
    expect(gaugeSizeOf('https://labelgauge.vercel.app/gauge-card#30mm')).toBe(30);
    expect(gaugeSizeOf('https://labelgauge.vercel.app/gauge-card#00mm')).toBeUndefined();
    expect(gaugeSizeOf('https://example.com/pack')).toBeUndefined();
  });

  it.each([0, 14, 45, 90, 180, -100])('gives level sizes when turned by %i degrees', (degrees) => {
    const { toMm } = mappingOf(scaleFromCard(square(degrees), 30));
    const [a, b, c] = [toMm([500, 500]), toMm([600, 500]), toMm([500, 600])];
    expect(b[0] - a[0]).toBeCloseTo(10);
    expect(b[1] - a[1]).toBeCloseTo(0);
    expect(c[1] - a[1]).toBeCloseTo(10);
  });

  it('knows which places are on it', () => {
    const isCard = isOnCard(square(0), 30);
    // The square starts 6 mm from the left and the top of a card of 85.6 by 54 mm.
    expect(isCard([1000, 1000])).toBe(true);
    expect(isCard([1600, 1300])).toBe(true);
    expect(isCard([780, 1000])).toBe(false);
    expect(isCard([1000, 1400])).toBe(false);
    expect(isCard([1700, 1000])).toBe(false);
  });
});
