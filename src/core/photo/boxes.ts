/** A line of text in a photo, as a rectangle that may be tilted, and that bends around its middle. */
export interface TextBox {
  /** The middle of the box. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** How far the box is turned to the right, in radians. Between -45° and 45°. */
  angle: number;
  /** At `u` from the middle, the line is `bend * u²` lower than in the middle. */
  bend: number;
}

/** A dot that is at least this likely to be text belongs to a line. */
const LEAST_CHANCE = 0.2;
/** The average that all dots of a line need. */
const LEAST_AVERAGE = 0.45;
/** The model marks the core of a line, so the box has to grow by this share of its height. */
const GROW = 1.4;
const LEAST_SIDE = 3;
/** Text that is this many times as tall as it is wide probably stands on its side. */
const TALL = 1.8;

type Point = [x: number, y: number];

/** Finds the lines in a map that gives, for each dot of a photo, the chance that it is text. */
export function findBoxes(map: ArrayLike<number>, width: number, height: number): TextBox[] {
  const isSeen = new Uint8Array(width * height);
  const boxes: TextBox[] = [];
  for (let start = 0; start < width * height; start++) {
    if (isSeen[start] || (map[start] as number) <= LEAST_CHANCE) continue;
    const dots = connected(map, width, height, start, isSeen);
    const average = dots.reduce((total, dot) => total + (map[dot] as number), 0) / dots.length;
    if (average < LEAST_AVERAGE) continue;
    const points = dots.map((dot): Point => [dot % width, Math.floor(dot / width)]);
    const core = straightened(smallestBox(outline(points)), points);
    if (Math.min(core.width, core.height) >= LEAST_SIDE) boxes.push(grown(core));
  }
  return boxes;
}

/** All dots of text that touch each other, from one of them. */
function connected(
  map: ArrayLike<number>,
  width: number,
  height: number,
  start: number,
  isSeen: Uint8Array,
): number[] {
  const dots = [start];
  isSeen[start] = 1;
  // The list grows while it is being read.
  for (const dot of dots) {
    const [x, y] = [dot % width, Math.floor(dot / width)];
    for (let down = Math.max(0, y - 1); down <= Math.min(height - 1, y + 1); down++) {
      for (let across = Math.max(0, x - 1); across <= Math.min(width - 1, x + 1); across++) {
        const next = down * width + across;
        if (isSeen[next] || (map[next] as number) <= LEAST_CHANCE) continue;
        isSeen[next] = 1;
        dots.push(next);
      }
    }
  }
  return dots;
}

/** The corners of the shape that a rubber band around the points would make. */
function outline(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Point[]) => {
    const kept: Point[] = [];
    for (const point of list) {
      while (kept.length >= 2 && !turnsLeft(kept.at(-2) as Point, kept.at(-1) as Point, point)) {
        kept.pop();
      }
      kept.push(point);
    }
    return kept.slice(0, -1);
  };
  const corners = [...half(sorted), ...half(sorted.reverse())];
  return corners.length > 0 ? corners : points.slice(0, 1);
}

const turnsLeft = (a: Point, b: Point, c: Point) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0;

/** The smallest rectangle around the corners. One of its sides always lies along the outline. */
function smallestBox(corners: Point[]): TextBox {
  const boxes = corners.map(([x, y], i) => {
    const next = corners[(i + 1) % corners.length] as Point;
    let angle = Math.atan2(next[1] - y, next[0] - x);
    // The same rectangle, described from the side that is closest to level.
    angle -= Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
    return boxAt(angle, corners);
  });
  return boxes.reduce((best, box) =>
    box.width * box.height < best.width * best.height ? box : best,
  );
}

function boxAt(angle: number, corners: Point[]): TextBox {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const across = corners.map(([x, y]) => x * cos + y * sin);
  const down = corners.map(([x, y]) => y * cos - x * sin);
  const [left, right] = [Math.min(...across), Math.max(...across)];
  const [top, bottom] = [Math.min(...down), Math.max(...down)];
  const [u, v] = [(left + right) / 2, (top + bottom) / 2];
  return {
    x: u * cos - v * sin,
    y: u * sin + v * cos,
    width: right - left + 1,
    height: bottom - top + 1,
    angle,
    bend: 0,
  };
}

/** Follows the middle of a long line, so that a bent line does not get a box that is too tall. */
function straightened(box: TextBox, points: Point[]): TextBox {
  if (box.width < box.height * 3) return box;
  const [cos, sin] = [Math.cos(box.angle), Math.sin(box.angle)];
  const columns = new Map<number, { top: number; bottom: number }>();
  for (const [x, y] of points) {
    const u = Math.round((x - box.x) * cos + (y - box.y) * sin);
    const v = (y - box.y) * cos - (x - box.x) * sin;
    const column = columns.get(u);
    if (!column) columns.set(u, { top: v, bottom: v });
    else {
      column.top = Math.min(column.top, v);
      column.bottom = Math.max(column.bottom, v);
    }
  }
  const middles = [...columns].map(([u, { top, bottom }]): Point => [u, (top + bottom) / 2]);
  const thick = [...columns.values()].map(({ top, bottom }) => bottom - top + 1);
  const [lift, slope, bend] = parabola(middles);
  return {
    x: box.x - lift * sin,
    y: box.y + lift * cos,
    width: box.width,
    // Most of the line has this height. Its ends are rounded, and its middle may touch a smudge.
    height: Math.min(box.height, thick.sort((a, b) => a - b)[Math.floor(thick.length * 0.8)] ?? 0),
    angle: box.angle + Math.atan(slope),
    bend,
  };
}

/** The `a`, `b` and `c` of `y = a + b x + c x²` with the least squared distance to the points. */
function parabola(points: Point[]): [number, number, number] {
  const reach = Math.max(1, ...points.map(([x]) => Math.abs(x)));
  // The points lie one step apart, but not exactly around zero, so all sums are needed.
  const total = (power: number, y?: true) =>
    points.reduce((sum, [x, value]) => sum + (x / reach) ** power * (y ? value : 1), 0);
  const [n, x1, x2, x3, x4] = [total(0), total(1), total(2), total(3), total(4)];
  const [y0, y1, y2] = [total(0, true), total(1, true), total(2, true)];
  const det = (m: [number, number, number][]) => {
    const [[a, b, c], [d, e, f], [g, h, k]] = m as [
      [number, number, number],
      [number, number, number],
      [number, number, number],
    ];
    return a * (e * k - f * h) - b * (d * k - f * g) + c * (d * h - e * g);
  };
  const whole = det([
    [n, x1, x2],
    [x1, x2, x3],
    [x2, x3, x4],
  ]);
  const a = det([
    [y0, x1, x2],
    [y1, x2, x3],
    [y2, x3, x4],
  ]);
  const b = det([
    [n, y0, x2],
    [x1, y1, x3],
    [x2, y2, x4],
  ]);
  const c = det([
    [n, x1, y0],
    [x1, x2, y1],
    [x2, x3, y2],
  ]);
  return [a / whole, b / whole / reach, c / whole / reach ** 2];
}

function grown(box: TextBox): TextBox {
  const extra = (box.width * box.height * GROW) / (box.width + box.height);
  return { ...box, width: box.width + extra, height: box.height + extra };
}

/** The way that text runs when it is not level: to the top of the photo, or to its foot. */
export type Sideways = 'up' | 'down';

export const mayBeSideways = ({ width, height }: TextBox) => height > width * TALL;

/** The box of text that stands on its side, turned so that its long side goes along the text. */
export function alongSideways(box: TextBox, way: Sideways): TextBox {
  const turn = way === 'up' ? -Math.PI / 2 : Math.PI / 2;
  return { ...box, width: box.height, height: box.width, angle: box.angle + turn, bend: 0 };
}

/** The same box on a photo that was turned until this text is level. */
export function madeLevel(box: TextBox, way: Sideways, photo: PhotoSize): TextBox {
  const { x, y, angle } = box;
  return way === 'up'
    ? { ...box, x: photo.height - y, y: x, angle: angle + Math.PI / 2 }
    : { ...box, x: y, y: photo.width - x, angle: angle - Math.PI / 2 };
}

export interface PhotoSize {
  width: number;
  height: number;
}

/** Whether another box already covers a good part of this one. */
export const isCovered = (box: TextBox, others: readonly TextBox[]) =>
  others.some((other) => {
    const shared = (a: number, wide: number, b: number, otherWide: number) =>
      Math.min(a + wide / 2, b + otherWide / 2) - Math.max(a - wide / 2, b - otherWide / 2);
    return (
      shared(box.x, box.width, other.x, other.width) > box.width * 0.25 &&
      shared(box.y, box.height, other.y, other.height) > box.height * 0.25
    );
  });
