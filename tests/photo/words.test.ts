import { describe, expect, it } from 'vitest';
import type { TextBox } from '../../src/core/photo/boxes';
import { toPhotoLines } from '../../src/core/photo/lines';
import {
  averageChance,
  lettersIn,
  toReadLine,
  type Letters,
  type ReadLetter,
} from '../../src/core/photo/words';

const LETTERS: Letters = [
  [1, 'a'],
  [2, 'b'],
  [4, ' '],
];
/** For each step, the chance of nothing, "a", "b", a sign that no label has, and a space. */
const steps = (...rows: number[][]) => rows.flat();

describe('lettersIn', () => {
  const read = (...rows: number[][]) => lettersIn(steps(...rows), rows.length, LETTERS);
  const nothing = [0.9, 0.1, 0, 0, 0];

  it('takes a letter that fills several steps once, and two of the same letter twice', () => {
    const wide = read([0, 1, 0, 0, 0], [0, 0.8, 0.2, 0, 0], nothing, [0, 0.7, 0, 0, 0]);
    expect(wide.map(({ letter }) => letter).join('')).toBe('aa');
    expect(wide.map(({ chance }) => chance)).toEqual([1, 0.7]);
    expect(wide.map(({ at }) => at)).toEqual([0.125, 0.875]);
  });

  it('is unsure when the model saw a sign that cannot be on the label', () => {
    const [found] = read([0.02, 0.06, 0.02, 0.9, 0]);
    expect(found).toMatchObject({ letter: 'a', chance: 0.06 });
  });

  it('gives the average chance of a line, and none for an empty line', () => {
    expect(averageChance(read([0, 1, 0, 0, 0], [0, 0, 0.5, 0, 0]))).toBe(0.75);
    expect(averageChance([])).toBe(0);
  });
});

describe('toReadLine', () => {
  const box: TextBox = { x: 100, y: 50, width: 200, height: 20, angle: 0, bend: 0 };
  const letters = (text: string, chances: number[] = []): ReadLetter[] =>
    [...text].map((letter, i) => ({
      letter,
      chance: chances[i] ?? 0.95,
      at: (i + 0.5) / text.length,
    }));

  it('makes words, each as sure as its least clear letter', () => {
    const { words } = toReadLine(letters('Net 500', [0.9, 0.6, 0.9]), box);
    expect(words.map(({ text }) => text)).toEqual(['Net', '500']);
    expect(words.map(({ confidence }) => Math.round(confidence))).toEqual([60, 95]);
  });

  it('puts words where they are printed', () => {
    const { words, baseline } = toReadLine(letters(' Net  500 '), box);
    expect(words[0]?.bbox).toMatchObject({ x0: 20, x1: 80, y1: 56.2 });
    expect(words[0]?.bbox.y0).toBeCloseTo(43.8);
    expect(words[1]?.bbox.x1).toBeCloseTo(180);
    expect(baseline).toEqual({ x0: 0, y0: 56.2, x1: 200, y1: 56.2 });
  });

  it('follows a line that is tilted or bent', () => {
    const tilted = toReadLine(letters('Net Quantity'), { ...box, angle: 0.1 });
    expect(tilted.baseline.y1 - tilted.baseline.y0).toBeCloseTo(200 * Math.sin(0.1));
    const bent = toReadLine(letters('aaa bbb ccc'), { ...box, bend: 0.001 });
    const feet = bent.words.map(({ bbox }) => bbox.y1);
    expect(feet[0]).toBeGreaterThan(feet[1] ?? 0);
    expect(feet[2]).toBeCloseTo(feet[0] ?? 0);
  });

  it('keeps a narrow space that the model saw', () => {
    const close = letters('Dabur India').map((item) => ({ ...item, at: 0.3 + item.at / 20 }));
    expect(toPhotoLines([toReadLine(close, box)])[0]?.text).toBe('Dabur India');
  });
});
