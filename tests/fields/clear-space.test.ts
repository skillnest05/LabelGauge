import { describe, expect, it } from 'vitest';
import { clearSpaceAround, areaToKeepClear, type Box } from '../../src/core/fields/clear-space';

const quantity: Box = [40, 40, 20, 4];
const around = (others: Box[], angle = 0) => clearSpaceAround(quantity, others, angle);

describe('clearSpaceAround', () => {
  it('measures to the nearest text on each side', () => {
    const others: Box[] = [
      [35, 30, 30, 6],
      [45, 20, 5, 5],
      [40, 47, 5, 3],
      [20, 41, 12, 3],
      [66, 38, 10, 10],
    ];
    expect(around(others)).toEqual({ aboveMm: 4, belowMm: 3, leftMm: 8, rightMm: 6 });
  });

  it('gives null when nothing is printed up to the edge', () => {
    expect(around([])).toEqual({ aboveMm: null, belowMm: null, leftMm: null, rightMm: null });
  });

  it('does not count text that is only diagonal from the quantity', () => {
    expect(around([[62, 46, 10, 3]])).toEqual({
      aboveMm: null,
      belowMm: null,
      leftMm: null,
      rightMm: null,
    });
  });

  it('gives zero for text that touches or overlaps', () => {
    expect(around([[42, 43, 10, 5]])).toMatchObject({ belowMm: 0, aboveMm: null });
    expect(around([[42, 36, 10, 5]])).toMatchObject({ aboveMm: 0, belowMm: null });
    expect(around([[58, 39.9, 10, 4.2]])).toMatchObject({ rightMm: 0 });
    expect(around([[30, 40, 11, 4]])).toMatchObject({ leftMm: 0 });
  });

  it('follows the direction of turned text', () => {
    // Text reading downwards: its top points to the right of the page.
    const toTheRight: Box = [63, 41, 2, 2];
    const underneath: Box = [45, 49, 5, 2];
    expect(around([toTheRight, underneath], 90)).toEqual({
      aboveMm: 3,
      belowMm: null,
      leftMm: null,
      rightMm: 5,
    });
    expect(around([toTheRight, underneath], -90)).toEqual({
      aboveMm: null,
      belowMm: 3,
      leftMm: 5,
      rightMm: null,
    });
    expect(around([toTheRight, underneath], 180)).toEqual({
      aboveMm: 5,
      belowMm: null,
      leftMm: 3,
      rightMm: null,
    });
  });

  it('does not measure slanted text', () => {
    expect(around([], 30)).toBeUndefined();
  });
});

describe('areaToKeepClear', () => {
  it('is one numeral high above and below, and two to each side', () => {
    expect(areaToKeepClear(quantity, 3, 0)).toEqual([34, 37, 32, 10]);
    expect(areaToKeepClear(quantity, 3, 90)).toEqual([37, 34, 26, 16]);
  });
});
