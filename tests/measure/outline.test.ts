import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { multiply, type Matrix } from '../../src/core/measure/geometry';
import { outlineBounds } from '../../src/core/measure/outline';

const MOVE = 0;
const LINE = 1;
const CURVE = 2;
const QUADRATIC = 3;
const CLOSE = 4;
const PLAIN: Matrix = [1, 0, 0, 1, 0, 0];

const square = [MOVE, 0, 0, LINE, 2, 0, LINE, 2, 3, LINE, 0, 3, CLOSE];

describe('outlineBounds', () => {
  it('measures straight outlines', () => {
    expect(outlineBounds(square, PLAIN)).toEqual({ minX: 0, minY: 0, maxX: 2, maxY: 3 });
  });

  it('uses where a curve really goes, not its control points', () => {
    expect(outlineBounds([MOVE, 0, 0, QUADRATIC, 1, 2, 2, 0], PLAIN)?.maxY).toBeCloseTo(1, 10);
    expect(outlineBounds([MOVE, 0, 0, CURVE, 0, 4, 4, 4, 4, 0], PLAIN)?.maxY).toBeCloseTo(3, 10);
    expect(outlineBounds([MOVE, 0, 0, CURVE, 4, 1, -3, 2, 1, 3], PLAIN)?.minX).toBeLessThan(0);
  });

  it('includes the point a line starts from', () => {
    const triangle = [MOVE, -1, 0, LINE, 2, 0, LINE, 2, 3, CLOSE];
    expect(outlineBounds(triangle, PLAIN)?.minX).toBe(-1);
  });

  it('follows curves sideways as well as up', () => {
    const box = outlineBounds([MOVE, 0, 0, QUADRATIC, 2, 1, 0, 2], PLAIN);
    expect(box?.maxX).toBeCloseTo(1, 10);
  });

  it('ignores a move that draws nothing', () => {
    expect(outlineBounds([...square, MOVE, 99, 99], PLAIN)?.maxX).toBe(2);
  });

  it('gives nothing for an empty outline', () => {
    expect(outlineBounds([], PLAIN)).toBeUndefined();
    expect(outlineBounds([MOVE, 5, 5], PLAIN)).toBeUndefined();
  });

  it('gives nothing for data it does not understand', () => {
    expect(outlineBounds([...square, 9], PLAIN)).toBeUndefined();
    expect(outlineBounds([MOVE, 0, 0, LINE, 2], PLAIN)).toBeUndefined();
  });

  it('contains every point of a curve, touching the edges', () => {
    const n = fc.double({ min: -5, max: 5, noNaN: true });
    fc.assert(
      fc.property(fc.tuple(n, n, n, n, n, n, n, n), ([x0, y0, x1, y1, x2, y2, x3, y3]) => {
        const box = outlineBounds([MOVE, x0, y0, CURVE, x1, y1, x2, y2, x3, y3], PLAIN);
        if (!box) throw new Error('no box');
        let highest = -Infinity;
        for (let i = 0; i <= 400; i++) {
          const t = i / 400;
          const u = 1 - t;
          const y = u ** 3 * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * y3;
          highest = Math.max(highest, y);
          expect(y).toBeLessThanOrEqual(box.maxY + 1e-9);
          expect(y).toBeGreaterThanOrEqual(box.minY - 1e-9);
        }
        expect(box.maxY - highest).toBeLessThan(0.01);
      }),
    );
  });
});

describe('multiply', () => {
  it('applies the second matrix first, as PDF does', () => {
    const move: Matrix = [1, 0, 0, 1, 10, 0];
    const double: Matrix = [2, 0, 0, 2, 0, 0];
    expect(multiply(double, move)).toEqual([2, 0, 0, 2, 20, 0]);
    expect(multiply(move, double)).toEqual([2, 0, 0, 2, 10, 0]);
  });
});
