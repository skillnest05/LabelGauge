import { describe, expect, it } from 'vitest';
import {
  alongSideways,
  findBoxes,
  isCovered,
  madeLevel,
  mayBeSideways,
  type TextBox,
} from '../../src/core/photo/boxes';

const [WIDTH, HEIGHT] = [200, 100];
/** A map with the chance of text in every dot. */
const mapOf = (chance: (x: number, y: number) => number) =>
  Float32Array.from({ length: WIDTH * HEIGHT }, (_, i) => chance(i % WIDTH, Math.floor(i / WIDTH)));
const find = (chance: (x: number, y: number) => number) => findBoxes(mapOf(chance), WIDTH, HEIGHT);

describe('findBoxes', () => {
  it('puts a box around each line, with room for the whole letters', () => {
    const boxes = find((x, y) =>
      x >= 20 && x < 120 && ((y >= 10 && y < 20) || (y >= 50 && y < 60)) ? 0.9 : 0,
    );
    expect(boxes).toHaveLength(2);
    const [first] = boxes;
    const extra = (100 * 10 * 1.4) / 110;
    expect(first?.x).toBeCloseTo(69.5);
    expect(first?.y).toBeCloseTo(14.5);
    expect(first?.width).toBeCloseTo(100 + extra);
    expect(first?.height).toBeCloseTo(10 + extra);
    expect(first?.angle).toBeCloseTo(0);
    expect(first?.bend).toBeCloseTo(0);
  });

  it('leaves out faint areas and specks', () => {
    expect(find((x, y) => (x < 100 && y < 20 ? 0.3 : 0))).toEqual([]);
    expect(find((x, y) => (x === 50 && y < 60 ? 0.9 : 0))).toEqual([]);
    expect(find((x, y) => (x === 50 && y === 50 ? 0.9 : 0))).toEqual([]);
    expect(find(() => 0)).toEqual([]);
  });

  it('finds the tilt of a line', () => {
    const slope = Math.tan(0.2);
    const [box] = find((x, y) =>
      x >= 20 && x < 180 && Math.abs(y - 50 - (x - 100) * slope) < 6 ? 0.9 : 0,
    );
    expect(box?.angle).toBeCloseTo(0.2, 1);
    expect(box?.y).toBeCloseTo(50, 0);
  });

  it('finds the bend of a line around a bottle, and does not make its box taller', () => {
    const [box] = find((x, y) =>
      x >= 10 && x < 190 && Math.abs(y - 30 - (x - 100) ** 2 * 0.003) < 5 ? 0.9 : 0,
    );
    expect(box?.bend).toBeCloseTo(0.003, 3);
    expect(box?.y).toBeCloseTo(30, 0);
    expect(box?.height).toBeLessThan(28);
  });

  it('describes a line that runs down as a tall box', () => {
    const [box] = find((x, y) => (x >= 40 && x < 50 && y >= 5 && y < 95 ? 0.9 : 0));
    expect(box?.height).toBeGreaterThan((box?.width ?? 0) * 3);
  });
});

describe('text that stands on its side', () => {
  const tall: TextBox = { x: 50, y: 120, width: 20, height: 100, angle: 0, bend: 0.1 };
  const photo = { width: 300, height: 400 };

  it('is looked for in tall boxes', () => {
    expect(mayBeSideways(tall)).toBe(true);
    expect(mayBeSideways({ ...tall, width: 60 })).toBe(false);
  });

  it.each(['up', 'down'] as const)('is level on a photo that was turned: %s', (way) => {
    const along = alongSideways(tall, way);
    expect(along).toMatchObject({ x: 50, y: 120, width: 100, height: 20, bend: 0 });
    const level = madeLevel(along, way, photo);
    expect(level.angle).toBeCloseTo(0);
    expect([level.x, level.y]).toEqual(way === 'up' ? [280, 50] : [120, 250]);
  });

  it('knows which boxes another box covers', () => {
    expect(isCovered(tall, [{ ...tall, x: 55, y: 100 }])).toBe(true);
    expect(isCovered(tall, [{ ...tall, x: 90 }])).toBe(false);
    expect(isCovered(tall, [])).toBe(false);
  });
});
