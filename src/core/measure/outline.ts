import type { Bounds, Matrix } from './geometry';

const MOVE = 0;
const LINE = 1;
const CURVE = 2;
const QUADRATIC = 3;
const CLOSE = 4;

type Point = [x: number, y: number];

/** Where a cubic curve turns back on one axis, as positions between 0 and 1. */
function turningPoints(p0: number, p1: number, p2: number, p3: number): number[] {
  const a = p3 - 3 * p2 + 3 * p1 - p0;
  const b = 2 * (p2 - 2 * p1 + p0);
  const c = p1 - p0;
  const solutions =
    Math.abs(a) < 1e-12
      ? [-c / b]
      : [1, -1].map((sign) => (-b + sign * Math.sqrt(b * b - 4 * a * c)) / (2 * a));
  return solutions.filter((t) => t > 0 && t < 1);
}

function cubicAt(t: number, p0: number, p1: number, p2: number, p3: number): number {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

/**
 * The exact box around a letter outline after a transform.
 * `outline` is pdf.js's list of numbers: a drawing command, then its points.
 * Returns `undefined` if nothing is drawn or the data is not understood.
 */
export function outlineBounds(outline: ArrayLike<number>, matrix: Matrix): Bounds | undefined {
  const [a, b, c, d, e, f] = matrix;
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  let position = 0;
  let current: Point = [0, 0];

  const nextPoint = (): Point => {
    const x = outline[position++] as number;
    const y = outline[position++] as number;
    return [a * x + c * y + e, b * x + d * y + f];
  };
  const include = ([x, y]: Point) => {
    box.minX = Math.min(box.minX, x);
    box.maxX = Math.max(box.maxX, x);
    box.minY = Math.min(box.minY, y);
    box.maxY = Math.max(box.maxY, y);
  };
  const curveTo = (p1: Point, p2: Point, end: Point) => {
    const start = current;
    include(start);
    include(end);
    for (const axis of [0, 1] as const) {
      for (const t of turningPoints(start[axis], p1[axis], p2[axis], end[axis])) {
        include([
          cubicAt(t, start[0], p1[0], p2[0], end[0]),
          cubicAt(t, start[1], p1[1], p2[1], end[1]),
        ]);
      }
    }
    current = end;
  };

  while (position < outline.length) {
    switch (outline[position++]) {
      case MOVE:
        current = nextPoint();
        break;
      case LINE:
        include(current);
        current = nextPoint();
        include(current);
        break;
      case CURVE:
        curveTo(nextPoint(), nextPoint(), nextPoint());
        break;
      case QUADRATIC: {
        const control = nextPoint();
        const end = nextPoint();
        const toward = (from: Point): Point => [
          from[0] + (2 / 3) * (control[0] - from[0]),
          from[1] + (2 / 3) * (control[1] - from[1]),
        ];
        curveTo(toward(current), toward(end), end);
        break;
      }
      case CLOSE:
        break;
      default:
        return undefined;
    }
  }
  // Damaged data gives NaN, which this also rejects.
  return box.maxX - box.minX >= 0 && box.maxY - box.minY >= 0 ? box : undefined;
}
