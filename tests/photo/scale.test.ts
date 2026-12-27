import { describe, expect, it } from 'vitest';
import { distance, isUsable, mappingOf, type PhotoScale } from '../../src/core/photo/scale';

const slanted: PhotoScale = {
  kind: 'flat',
  corners: [
    [20, 30],
    [180, 10],
    [200, 220],
    [10, 190],
  ],
  widthMm: 80,
  heightMm: 100,
};
const line: PhotoScale = { kind: 'line', from: [10, 10], to: [10, 110], lengthMm: 50 };

describe('a flat side', () => {
  const { toMm, toPhoto } = mappingOf(slanted);

  it.each([
    [
      [20, 30],
      [0, 0],
    ],
    [
      [180, 10],
      [80, 0],
    ],
    [
      [200, 220],
      [80, 100],
    ],
    [
      [10, 190],
      [0, 100],
    ],
  ] as const)('puts the corner at %j on %j mm', ([x, y], [right, down]) => {
    const [a, b] = toMm([x, y]);
    expect(a).toBeCloseTo(right, 6);
    expect(b).toBeCloseTo(down, 6);
  });

  it('goes back to the same place on the photo', () => {
    const [x, y] = toPhoto(toMm([77, 91]));
    expect([x, y]).toEqual([expect.closeTo(77, 6), expect.closeTo(91, 6)]);
  });

  it('corrects perspective: the middle of the side is where its diagonals cross', () => {
    const [x, y] = toPhoto([40, 50]);
    const across = (180 * (y - 30)) / (x - 20);
    expect(across).toBeCloseTo((180 * 190) / 180, 4);
  });
});

it('turns a known length into a scale', () => {
  const { toMm, toPhoto } = mappingOf(line);
  expect(distance(toMm([0, 0]), toMm([30, 40]))).toBeCloseTo(25, 6);
  expect(toPhoto([5, 10])).toEqual([10, 20]);
});

describe('isUsable', () => {
  it('accepts real sizes and corners in order', () => {
    expect(isUsable(slanted)).toBe(true);
    expect(isUsable(line)).toBe(true);
  });

  it.each([
    ['no width', { ...slanted, widthMm: 0 }],
    ['no length', { ...line, lengthMm: 0 }],
    ['two marks in one place', { ...line, to: [10, 10.5] }],
    ['height and width mixed up', { ...slanted, widthMm: 200, heightMm: 80 }],
    [
      'crossed corners',
      {
        ...slanted,
        corners: [
          [0, 0],
          [10, 10],
          [10, 0],
          [0, 10],
        ],
      },
    ],
    [
      'corners in the wrong direction',
      {
        ...slanted,
        corners: [
          [0, 0],
          [0, 10],
          [10, 10],
          [10, 0],
        ],
      },
    ],
  ] as [string, PhotoScale][])('refuses %s', (_, scale) => {
    expect(isUsable(scale)).toBe(false);
  });
});
