import { describe, expect, it } from 'vitest';
import {
  hasOtherInk,
  lettersFromPixels,
  lowestContrast,
  luminance,
} from '../../src/core/measure/pixels';

type Rgb = [number, number, number];
type Block = [x: number, y: number, width: number, height: number];

/** A drawing made of blocks. Each pixel is 0.1 mm. */
function draw(
  blocks: Block[],
  ink: Rgb = [0, 0, 0],
  paper: Rgb = [255, 255, 255],
  size: [number, number] = [100, 50],
) {
  const [width, height] = size;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const isInk = blocks.some(([bx, by, w, h]) => x >= bx && x < bx + w && y >= by && y < by + h);
      data.set([...(isInk ? ink : paper), 255], (y * width + x) * 4);
    }
  return { data, width, height };
}

describe('lettersFromPixels', () => {
  const two: Block[] = [
    [10, 10, 15, 30],
    [40, 12, 20, 28],
  ];

  it('measures one shape for each letter', () => {
    const { letters, contrastRatio } = lettersFromPixels(draw(two), '5 A', 0.1);
    expect(letters).toMatchObject({ state: 'measured', digitsMm: 3 });
    expect(letters).toHaveProperty('capitalsMm', expect.closeTo(2.8, 5));
    expect(contrastRatio).toBeCloseTo(21, 1);
  });

  it('works for light letters on a dark colour', () => {
    const { letters } = lettersFromPixels(draw(two, [255, 255, 255], [0, 60, 0]), '56', 0.1);
    expect(letters).toMatchObject({ digitsMm: expect.closeTo(2.8, 5) });
  });

  it('joins the dot to its stem', () => {
    const dotted: Block[] = [
      [10, 10, 4, 4],
      [10, 18, 4, 22],
      [40, 10, 15, 30],
    ];
    expect(lettersFromPixels(draw(dotted), 'i5', 0.1).letters).toMatchObject({ lowercaseMm: 3 });
  });

  it('keeps letters apart when one hangs slightly over the next', () => {
    const kerned: Block[] = [
      [10, 10, 20, 5],
      [18, 15, 4, 25],
      [28, 20, 15, 20],
    ];
    expect(lettersFromPixels(draw(kerned), 'Ta', 0.1).letters).toMatchObject({
      capitalsMm: 3,
      lowercaseMm: 2,
    });
  });

  it('ignores a speck', () => {
    const { letters } = lettersFromPixels(draw([...two, [80, 5, 1, 1]]), '56', 0.05);
    expect(letters.state).toBe('measured');
  });

  it('gives no answer when shapes and letters do not match up', () => {
    const expected = { state: 'unmeasurable', reason: 'unknown-letters' };
    expect(lettersFromPixels(draw(two), '567', 0.1).letters).toEqual(expected);
    expect(lettersFromPixels(draw([]), '5', 0.1).letters).toEqual(expected);
  });

  it('gives no answer when something touches the edge, or the ink is too faint', () => {
    expect(lettersFromPixels(draw([[0, 10, 30, 30]]), '5', 0.1).letters.state).toBe('unmeasurable');
    const faint = draw(two, [245, 245, 245]);
    expect(lettersFromPixels(faint, '56', 0.1).letters.state).toBe('unmeasurable');
  });
});

describe('contrast', () => {
  it('uses the WCAG brightness of a colour', () => {
    expect(luminance([255, 255, 255])).toBeCloseTo(1, 10);
    expect(luminance([0, 0, 0])).toBe(0);
    expect(luminance([255, 0, 0])).toBeCloseTo(0.2126, 6);
  });

  it('takes the closest match between letter and background', () => {
    expect(lowestContrast([1, 1], [0, 0])).toBeCloseTo(21, 10);
    expect(
      lowestContrast(
        [0],
        [0, 0.2, 0.45].map((v) => v + 0.05),
      ),
    ).toBeCloseTo(2, 10);
    expect(lowestContrast([0.5], [0, 1])).toBe(1);
  });

  it('is not decided by a few stray pixels', () => {
    const zeros = Array<number>(99).fill(0);
    const ones = Array<number>(99).fill(1);
    expect(lowestContrast([1], [...zeros, 1])).toBeCloseTo(21, 10);
    expect(lowestContrast([...ones, 0], [0])).toBeCloseTo(21, 10);
  });

  it('gives no answer without pixels on both sides', () => {
    expect(lowestContrast([], [1])).toBeUndefined();
    expect(lowestContrast([1], [])).toBeUndefined();
  });
});

describe('hasOtherInk', () => {
  const letters: Block = [30, 20, 20, 10];

  it('ignores the text itself and any plain background', () => {
    expect(hasOtherInk(draw([letters]), [letters])).toBe(false);
    expect(hasOtherInk(draw([letters], [255, 255, 255], [0, 90, 60]), [letters])).toBe(false);
  });

  it('notices a line or picture outside the text', () => {
    expect(hasOtherInk(draw([letters, [0, 45, 100, 1]]), [letters])).toBe(true);
    expect(hasOtherInk(draw([letters, [70, 5, 10, 10]]), [letters])).toBe(true);
  });

  it('ignores a few stray pixels, and an area that is all text', () => {
    expect(hasOtherInk(draw([letters, [80, 5, 2, 1]]), [letters])).toBe(false);
    expect(hasOtherInk(draw([letters]), [[0, 0, 100, 50]])).toBe(false);
  });
});
