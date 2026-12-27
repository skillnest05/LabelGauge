export type Point = [x: number, y: number];

/** What the user marked on a photo so that sizes in it become real. Points are places on the photo. */
export type PhotoScale =
  /** The four corners of a flat side, clockwise from the top left. Also corrects a slanted photo. */
  | { kind: 'flat'; corners: [Point, Point, Point, Point]; widthMm: number; heightMm: number }
  /** Two points with a known distance, for round packs and other shapes. */
  | { kind: 'line'; from: Point; to: Point; lengthMm: number };

export interface Mapping {
  toMm(point: Point): Point;
  toPhoto(point: Point): Point;
}

/** A slanted photo changes the shape of a side a little. More than this means a mix-up. */
const MOST_CHANGE = 1.5;

/**
 * Whether the marks make sense: real sizes, corners that go around a side without crossing, and a
 * shape that fits the sizes. The last one catches a height and width that were mixed up.
 */
export function isUsable(scale: PhotoScale): boolean {
  if (scale.kind === 'line') return scale.lengthMm > 0 && distance(scale.from, scale.to) > 1;
  const { corners, widthMm, heightMm } = scale;
  if (!(widthMm > 0 && heightMm > 0)) return false;
  const [a, b, c, d] = corners;
  const shape = (distance(a, b) + distance(d, c)) / (distance(a, d) + distance(b, c));
  const change = shape / (widthMm / heightMm);
  if (!(change < MOST_CHANGE && change > 1 / MOST_CHANGE)) return false;
  return corners.every((corner, i) => {
    const [next, after] = [corners[(i + 1) % 4] as Point, corners[(i + 2) % 4] as Point];
    const turn =
      (next[0] - corner[0]) * (after[1] - next[1]) - (next[1] - corner[1]) * (after[0] - next[0]);
    return turn > 1;
  });
}

/** Goes from places on the photo to millimetres on the pack, and back. */
export function mappingOf(scale: PhotoScale): Mapping {
  if (scale.kind === 'line') {
    const mmPerUnit = scale.lengthMm / distance(scale.from, scale.to);
    return {
      toMm: ([x, y]) => [x * mmPerUnit, y * mmPerUnit],
      toPhoto: ([x, y]) => [x / mmPerUnit, y / mmPerUnit],
    };
  }
  const { corners, widthMm, heightMm } = scale;
  const toPhoto = fromSquare(corners);
  const toSquare = inverse(toPhoto);
  return {
    toMm(point) {
      const [u, v] = apply(toSquare, point);
      return [u * widthMm, v * heightMm];
    },
    toPhoto: ([x, y]) => apply(toPhoto, [x / widthMm, y / heightMm]),
  };
}

export const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

type Matrix = [number, number, number, number, number, number, number, number, number];

function apply([a, b, c, d, e, f, g, h, k]: Matrix, [x, y]: Point): Point {
  const w = g * x + h * y + k;
  return [(a * x + b * y + c) / w, (d * x + e * y + f) / w];
}

/** The perspective that takes a square of size 1 to four corners, clockwise from the top left. */
function fromSquare([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]: [
  Point,
  Point,
  Point,
  Point,
]): Matrix {
  const [dx1, dx2, dx3] = [x1 - x2, x3 - x2, x0 - x1 + x2 - x3];
  const [dy1, dy2, dy3] = [y1 - y2, y3 - y2, y0 - y1 + y2 - y3];
  const base = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / base;
  const h = (dx1 * dy3 - dx3 * dy1) / base;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
}

function inverse([a, b, c, d, e, f, g, h, k]: Matrix): Matrix {
  return [
    e * k - f * h,
    c * h - b * k,
    b * f - c * e,
    f * g - d * k,
    a * k - c * g,
    c * d - a * f,
    d * h - e * g,
    b * g - a * h,
    a * e - b * d,
  ];
}
