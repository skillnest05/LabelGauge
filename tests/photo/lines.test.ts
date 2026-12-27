import { describe, expect, it } from 'vitest';
import {
  toPhotoLines,
  toSidewaysLines,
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

  it('puts a word that only one reading found back in its line', () => {
    const [mrp, price] = [word('MRP', 100), word('₹50', 260)];
    expect(texts([line([mrp, price]), line([word('(incl.)', 148)])])).toEqual(['MRP (incl.) ₹50']);
  });

  it('asks about the words around a sign that is too unclear to keep', () => {
    const smudge = { text: '-', confidence: 12, bbox: { x0: 192, y0: 90, x1: 200, y1: 93 } };
    const words = [word('Write', 32), word('Manager', 100), smudge, word('Consumer', 208)];
    const [found] = toPhotoLines([line(words)]);
    expect(found?.text).toBe('Write Manager Consumer');
    expect(found?.words.map(({ confidence }) => confidence >= 80)).toEqual([true, false, false]);
  });

  it('joins words of a line that still bends a little', () => {
    const bent = line([word('Facial', 100, 100), word('Balm', 284, 108)]);
    expect(texts([bent, line([word('Shaving', 184, 104)])])).toEqual(['Facial Shaving Balm']);
  });

  it('takes a letter before a price for the rupee sign, but asks about it', () => {
    const [found] = toPhotoLines([line('MRP F445.00')]);
    expect(found?.text).toBe('MRP ₹445.00');
    expect(found?.words[1]?.confidence).toBeLessThan(80);
  });

  it('completes "(ncl." after a thin first letter was lost, but asks about it', () => {
    const [found] = toPhotoLines([line('(ncl. of all taxes)')]);
    expect(found?.text).toBe('(incl. of all taxes)');
    expect(found?.words[0]?.confidence).toBeLessThan(80);
    expect(texts([line('(ind. of')])).toEqual(['(incl. of']);
    expect(texts([line('Ind. Area')])).toEqual(['Ind. Area']);
  });

  it('works out a size when no letter is tall, and a height when a line has no length', () => {
    expect(toPhotoLines([line('gypsy')])[0]?.size).toBeCloseTo((20 * 0.8) / 0.72);
    const flat = { ...line('Soap'), baseline: { x0: 5, y0: 90, x1: 5, y1: 95 } };
    expect(toPhotoLines([flat])[0]?.start).toEqual([100, 90]);
  });

  it('does not mix two lines that stand above each other', () => {
    const [upper, lower] = [line('Net Quantity: 50 ml'), line('MRP Rs. 149.00', { y: 107 })];
    expect(texts([upper, lower])).toEqual(['Net Quantity: 50 ml', 'MRP Rs. 149.00']);
  });

  it('splits a line where the lines above and below show a new column', () => {
    const mixed = line([word('Tarana', 100), word('Ltd.', 180), word('Aroma', 240)]);
    const right = (y: number) => line('Mfd. by:', { x: 240, y });
    expect(texts([right(70), mixed, right(130)])).toEqual([
      'Mfd. by:',
      'Tarana Ltd.',
      'Aroma',
      'Mfd. by:',
    ]);
    // A line that starts there on one side only can be chance.
    expect(texts([right(70), mixed])).toContain('Tarana Ltd. Aroma');
  });
});

describe('toSidewaysLines', () => {
  const photo = { width: 300, height: 400 };

  it('puts text that runs to the top of the photo back in its place', () => {
    const [found] = toSidewaysLines([line('Batch 28')], 'up', photo);
    expect(found).toMatchObject({ text: 'Batch 28', way: 'up', start: [100, 300] });
    // Five letters of 12 dots, from 100 dots above the foot of the photo.
    expect(found?.words[0]?.box).toEqual([80, 240, 20, 60]);
  });

  it('puts text that runs to the foot of the photo back in its place', () => {
    const [found] = toSidewaysLines([line('Batch 28')], 'down', photo);
    expect(found).toMatchObject({ way: 'down', start: [200, 100] });
    expect(found?.words[0]?.box).toEqual([200, 100, 20, 60]);
  });
});

describe('a stamped slash that was read as 1', () => {
  it.each([
    ['2991-', '299/-'],
    ['1.471ml', '1.47/ml'],
    ['0.7519', '0.7519'],
    ['110', '110'],
    ['11-', '11-'],
  ])('turns "%s" into "%s"', (read, text) => {
    const [found] = toPhotoLines([line(`Rs ${read}`)]);
    expect(found?.text).toBe(`Rs ${text}`);
    expect((found?.words.at(-1)?.confidence ?? 0) < 80).toBe(read !== text);
  });
});
