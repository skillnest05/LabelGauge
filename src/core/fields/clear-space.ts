import type { NetQuantity } from '../rules/types';

/** [x, y, width, height] in millimetres from the top left of the page. */
export type Box = [x: number, y: number, width: number, height: number];

type Sides = { left: number; right: number; top: number; bottom: number };

/** How many quarter turns clockwise the text is from level, or `undefined` if it is slanted. */
function quarterTurns(angle: number): number | undefined {
  const turns = Math.round(angle / 90);
  return Math.abs(angle - turns * 90) < 1 ? (turns + 4) % 4 : undefined;
}

/** Turns a box so that text at this angle reads from left to right. */
function level([x, y, width, height]: Box, turns: number): Sides {
  const right = x + width;
  const bottom = y + height;
  const sides: Sides[] = [
    { left: x, right, top: y, bottom },
    { left: y, right: bottom, top: -right, bottom: -x },
    { left: -right, right: -x, top: -bottom, bottom: -y },
    { left: -bottom, right: -y, top: x, bottom: right },
  ];
  return sides[turns] as Sides;
}

/**
 * Measures the blank space from the quantity to the nearest text on each side, as the reader sees it.
 * `null` means nothing is printed up to the edge. Slanted text is not measured.
 */
export function clearSpaceAround(
  quantity: Box,
  others: Box[],
  angle: number,
): NetQuantity['clearSpace'] {
  const turns = quarterTurns(angle);
  if (turns === undefined) return undefined;
  const own = level(quantity, turns);
  const gaps = { aboveMm: [], belowMm: [], leftMm: [], rightMm: [] } as Record<string, number[]>;

  for (const other of others.map((box) => level(box, turns))) {
    const isInColumn = other.left < own.right && other.right > own.left;
    const isInRow = other.top < own.bottom && other.bottom > own.top;
    // How far apart they are in each direction. Below zero means they overlap.
    const distances: [string, number][] = [
      ...(isInColumn
        ? ([
            ['aboveMm', own.top - other.bottom],
            ['belowMm', other.top - own.bottom],
          ] as [string, number][])
        : []),
      ...(isInRow
        ? ([
            ['leftMm', own.left - other.right],
            ['rightMm', other.left - own.right],
          ] as [string, number][])
        : []),
    ];
    // An overlapping text counts on the side where it overlaps least.
    const [side, gap] = distances.sort((a, b) => b[1] - a[1])[0] ?? [];
    if (side !== undefined && gap !== undefined) gaps[side]?.push(Math.max(0, gap));
  }
  const nearest = (side: string) => {
    const found = gaps[side] as number[];
    return found.length > 0 ? Math.min(...found) : null;
  };
  return {
    aboveMm: nearest('aboveMm'),
    belowMm: nearest('belowMm'),
    leftMm: nearest('leftMm'),
    rightMm: nearest('rightMm'),
  };
}

/** The quantity and the space the rule wants around it, as a box on the page. */
export function areaToKeepClear(quantity: Box, numeralMm: number, angle: number): Box {
  const isTurned = (quarterTurns(angle) ?? 0) % 2 === 1;
  const [across, down] = isTurned ? [numeralMm, 2 * numeralMm] : [2 * numeralMm, numeralMm];
  const [x, y, width, height] = quantity;
  return [x - across, y - down, width + 2 * across, height + 2 * down];
}
