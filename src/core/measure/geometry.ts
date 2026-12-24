/** A PDF transform: x' = a·x + c·y + e and y' = b·x + d·y + f. */
export type Matrix = [a: number, b: number, c: number, d: number, e: number, f: number];

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** Combines two transforms. `inner` is applied to a point first. */
export function multiply(outer: Matrix, inner: Matrix): Matrix {
  const [a, b, c, d, e, f] = outer;
  return [
    a * inner[0] + c * inner[1],
    b * inner[0] + d * inner[1],
    a * inner[2] + c * inner[3],
    b * inner[2] + d * inner[3],
    a * inner[4] + c * inner[5] + e,
    b * inner[4] + d * inner[5] + f,
  ];
}

export function join(boxes: Bounds[]): Bounds | undefined {
  if (boxes.length === 0) return undefined;
  return {
    minX: Math.min(...boxes.map((box) => box.minX)),
    minY: Math.min(...boxes.map((box) => box.minY)),
    maxX: Math.max(...boxes.map((box) => box.maxX)),
    maxY: Math.max(...boxes.map((box) => box.maxY)),
  };
}

/**
 * Turns page positions so that the text's baseline is horizontal. Sizes stay the same.
 * `matrix` is the transform the text is drawn with.
 */
export function alongBaseline(matrix: Matrix): Matrix {
  const length = Math.hypot(matrix[0], matrix[1]) || 1;
  const cos = matrix[0] / length;
  const sin = matrix[1] / length;
  return [cos, -sin, sin, cos, 0, 0];
}
