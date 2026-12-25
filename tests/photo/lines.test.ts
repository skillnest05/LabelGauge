import { describe, expect, it } from 'vitest';
import {
  addLines,
  clearLetters,
  slantOf,
  toPhotoLines,
  type ReadLine,
  type ReadWord,
} from '../../src/core/photo/lines';

/** A word whose letters are 20 dots tall and 12 wide, which is a font size of about 28. */
const word = (text: string, x: number, y = 100, confidence = 95): ReadWord => ({
  text,
  confidence,
  bbox: { x0: x, y0: y - 20, x1: x + text.length * 12, y1: y },
});
/** Words with one space between them, or the given words. */
function line(content: string | ReadWord[], { x = 100, y = 100, slope = 0, sure = 95 } = {}) {
  let next = x;
  const words =
    typeof content === 'string'
      ? content.split(' ').map((text) => {
          const placed = word(text, next, y, sure);
          next = placed.bbox.x1 + 8;
          return placed;
        })
      : content;
  const [x0, x1] = [words[0]?.bbox.x0 ?? 0, words.at(-1)?.bbox.x1 ?? 0];
  return { words, baseline: { x0, y0: y, x1, y1: y + (x1 - x0) * slope } } satisfies ReadLine;
}
const texts = (lines: ReadLine[]) => toPhotoLines(lines).map(({ text }) => text);

describe('toPhotoLines', () => {
  it('keeps the place of every word in the text', () => {
    const [found] = toPhotoLines([line('Net Qty: 500 g')]);
    expect(found?.text).toBe('Net Qty: 500 g');
    expect(found?.words.map(({ start, end }) => found.text.slice(start, end))).toEqual([
      'Net',
      'Qty:',
      '500',
      'g',
    ]);
    expect(found?.start).toEqual([100, 100]);
    expect(found?.size).toBeCloseTo(20 / 0.72);
  });

  it('splits two columns that were read as one line', () => {
    expect(texts([line([word('MRP', 100), word('Made', 400), word('in', 456)])])).toEqual([
      'MRP',
      'Made in',
    ]);
  });

  it('joins a line that was cut in two, even in the middle of a word', () => {
    expect(texts([line([word('Address:', 100)]), line([word('Pune', 204)])])).toEqual([
      'Address: Pune',
    ]);
    expect(texts([line([word('Kara', 148)]), line([word('Mysuru', 100 - 24)])])).toEqual([
      'MysuruKara',
    ]);
  });

  it('does not join lines of different sizes, or one above the other', () => {
    const large = { ...word('500', 180), bbox: { x0: 180, y0: 40, x1: 260, y1: 100 } };
    expect(texts([line([word('Net', 100)]), line([large])])).toHaveLength(2);
    expect(texts([line('One'), line('Two', { y: 130 })])).toEqual(['One', 'Two']);
  });

  it('reads other currency signs as rupees', () => {
    expect(texts([line('MRP £125.00'), line('USP ¥0.25', { y: 200 })])).toEqual([
      'MRP ₹125.00',
      'USP ₹0.25',
    ]);
  });

  it('leaves out frames, patterns and guesses, but keeps a doubtful price', () => {
    expect(texts([line('| Pinak |')])).toEqual(['Pinak']);
    expect(texts([line('~ — |')])).toEqual([]);
    expect(texts([line('xk qj', { sure: 30 })])).toEqual([]);
    expect(texts([line([word('MRP', 100), word('~', 144, 100, 10), word('60', 164)])])).toEqual([
      'MRP 60',
    ]);
    const [price] = toPhotoLines([line([word('MRP', 100), word('260', 144, 100, 12)])]);
    expect(price?.text).toBe('MRP 260');
    expect(price?.words[1]?.confidence).toBe(12);
  });

  it('works out a size when no letter is tall, and a height when a line has no length', () => {
    expect(toPhotoLines([line('gypsy')])[0]?.size).toBeCloseTo((20 * 0.8) / 0.72);
    const flat = { ...line('Soap'), baseline: { x0: 5, y0: 90, x1: 5, y1: 95 } };
    expect(toPhotoLines([flat])[0]?.start).toEqual([100, 90]);
  });
});

describe('slantOf', () => {
  const words = 'Manufactured by Kaveri Home Care';

  it('finds how the slope changes from top to bottom', () => {
    const slopeAt = (y: number) => 0.01 + 0.00002 * y;
    const lines = [100, 400, 700, 1000, 1300].map((y) => line(words, { y, slope: slopeAt(y) }));
    // The lines start at 100, so that is where their height is exactly `y`.
    const { slope, change } = slantOf(lines, 100);
    expect(slope).toBeCloseTo(0.01, 6);
    expect(change).toBeCloseTo(0.00002, 8);
  });

  it('ignores a line that is far off the others', () => {
    const lines = [100, 400, 700, 1000].map((y) => line(words, { y, slope: 0.02 }));
    const { slope, change } = slantOf([...lines, line(words, { y: 550, slope: 0.4 })], 100);
    expect(slope).toBeCloseTo(0.02, 6);
    expect(change).toBeCloseTo(0, 8);
  });

  it('does not guess a change from a few lines, or from lines at one height', () => {
    expect(slantOf([], 100)).toEqual({ slope: 0, change: 0 });
    const one = slantOf([line(words, { slope: 0.02 })], 100);
    expect(one.slope).toBeCloseTo(0.02, 6);
    expect(one.change).toBe(0);
    expect(slantOf(Array(4).fill(line(words)), 100)).toEqual({ slope: 0, change: 0 });
    const upright = { ...line(words), baseline: { x0: 5, y0: 0, x1: 5, y1: 90 } };
    expect(slantOf([upright], 100).slope).toBe(0);
  });
});

describe('addLines', () => {
  it('adds only clear lines in a new place', () => {
    const first = [line('Net Qty: 500 g')];
    const again = line('Net Qty: 5OO g');
    const banner = line('Vashmo', { y: 300 });
    const blur = line('Wxhm', { y: 500, sure: 40 });
    expect(addLines(first, [again, banner, blur])).toEqual([...first, banner]);
  });

  it('does not let a guess hide a clear line', () => {
    const guess = line('gE1', { sure: 20 });
    const clear = line('Soap');
    expect(addLines([guess], [clear])).toEqual([guess, clear]);
    expect(addLines([], [line([])])).toEqual([]);
  });
});

it('counts only letters that are clear', () => {
  expect(clearLetters([line('Net Qty: | a'), line('blur', { sure: 50 })])).toBe('NetQty:'.length);
});
