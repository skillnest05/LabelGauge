import { describe, expect, it } from 'vitest';
import { IDENTITY, type Matrix } from '../../src/core/measure/geometry';
import {
  groupIntoLines,
  placeGlyphs,
  type FontInfo,
  type PdfGlyph,
  type StepNumbers,
} from '../../src/core/measure/text-runs';

const names = [
  'save',
  'restore',
  'transform',
  'setGState',
  'beginText',
  'setCharSpacing',
  'setWordSpacing',
  'setHScale',
  'setLeading',
  'setFont',
  'setTextRenderingMode',
  'setTextRise',
  'moveText',
  'setLeadingMoveText',
  'setTextMatrix',
  'nextLine',
  'showText',
  'beginMarkedContent',
  'beginMarkedContentProps',
  'endMarkedContent',
  'paintFormXObjectBegin',
  'paintFormXObjectEnd',
  'beginGroup',
  'endGroup',
  'setLineWidth',
  'setFillRGBColor',
  'setStrokeRGBColor',
  'setFillColorN',
  'setStrokeColorN',
] as const;
const STEP = Object.fromEntries(names.map((name, i) => [name, i])) as StepNumbers;

const plainFont: FontInfo = {
  name: 'NotoSans',
  isEmbedded: true,
  isType3: false,
  isVertical: false,
  isComposite: false,
  widthUnit: 0.001,
};
/** Every letter is 500 wide, which is half the font size. */
const letters = (text: string): PdfGlyph[] =>
  [...text].map((unicode) => ({
    fontChar: unicode,
    unicode,
    width: 500,
    isSpace: unicode === ' ',
    isInFont: true,
  }));

type Step = [name: (typeof names)[number], ...args: unknown[]];
function place(steps: Step[], font: Partial<FontInfo> = {}) {
  return placeGlyphs(
    { fnArray: steps.map(([name]) => STEP[name]), argsArray: steps.map(([, ...args]) => args) },
    STEP,
    IDENTITY,
    () => ({ ...plainFont, ...font }),
    (layer) => layer !== 'hidden',
  );
}
const show = (text: string): Step => ['showText', letters(text)];
const start: Step[] = [['beginText'], ['setFont', 'f1', 10]];
const positions = (steps: Step[]) =>
  place([...start, ...steps]).map((glyph) => [glyph.matrix[4], glyph.matrix[5]]);

describe('placeGlyphs', () => {
  it('moves along by the width of each letter', () => {
    expect(positions([show('ABC')])).toEqual([
      [0, 0],
      [5, 0],
      [10, 0],
    ]);
  });

  it('adds letter and word spacing, and takes away kerning', () => {
    expect(positions([['setCharSpacing', 1], ['setWordSpacing', 2], show('A B')])).toEqual([
      [0, 0],
      [6, 0],
      [14, 0],
    ]);
    expect(positions([['showText', [...letters('A'), 100, ...letters('B')]]])).toEqual([
      [0, 0],
      [4, 0],
    ]);
  });

  it('stretches spacing and letters together', () => {
    const [, second] = place([...start, ['setHScale', 50], show('AB')]);
    expect(second?.matrix).toEqual([5, 0, 0, 10, 2.5, 0]);
  });

  it('follows line moves', () => {
    expect(
      positions([
        ['moveText', 3, 4],
        show('A'),
        ['setLeadingMoveText', 0, -12],
        show('B'),
        ['nextLine'],
        show('C'),
      ]),
    ).toEqual([
      [3, 4],
      [3, -8],
      [3, -20],
    ]);
    expect(positions([['setLeading', 12], show('A'), ['nextLine'], show('B')])).toEqual([
      [0, 0],
      [0, -12],
    ]);
  });

  it('raises text', () => {
    expect(positions([['setTextRise', 2], show('A')])).toEqual([[0, 2]]);
  });

  it('accepts a text matrix as six numbers or one list', () => {
    const matrix: Matrix = [2, 0, 0, 2, 7, 8];
    expect(positions([['setTextMatrix', ...matrix], show('A')])).toEqual([[7, 8]]);
    expect(positions([['setTextMatrix', new Float32Array(matrix)], show('A')])).toEqual([[7, 8]]);
  });

  it('turns letters over for a negative font size', () => {
    const [first, second] = place([['beginText'], ['setFont', 'f1', -10], show('AB')]);
    expect(first?.matrix.slice(0, 4)).toEqual([-10, 0, 0, -10]);
    expect(second?.matrix[4]).toBe(-5);
  });

  it('adds letter spacing in the reading direction of turned letters', () => {
    const steps: Step[] = [
      ['beginText'],
      ['setFont', 'f1', -10],
      ['setCharSpacing', 1],
      show('AB'),
    ];
    // The letter moves 5 to the left and its spacing 1 to the right... of the turned line.
    expect(place(steps)[1]?.matrix[4]).toBe(-4);
  });

  it('starts from the page when nothing is set', () => {
    expect(place([show('A')])).toEqual([]);
    expect(place([['beginText'], ['endMarkedContent'], ['save']])).toEqual([]);
  });

  it('restores the earlier state after saved parts, groups and placed objects', () => {
    const steps: Step[] = [
      ['save'],
      ['transform', 1, 0, 0, 1, 50, 0],
      ['restore'],
      ['beginGroup', {}],
      ['transform', 1, 0, 0, 1, 60, 0],
      ['endGroup'],
      ['paintFormXObjectBegin', [1, 0, 0, 1, 70, 0], null],
      ...start,
      show('A'),
      ['paintFormXObjectEnd'],
      ['paintFormXObjectBegin', null, null],
      ...start,
      show('B'),
      ['paintFormXObjectEnd'],
      ['restore'],
    ];
    expect(place(steps).map((glyph) => glyph.matrix[4])).toEqual([70, 0]);
  });

  it('takes the font and opacity from a graphics state', () => {
    const steps: Step[] = [
      ['beginText'],
      [
        'setGState',
        [
          ['Font', ['f2', 20]],
          ['LW', 1],
        ],
      ],
      show('A'),
    ];
    expect(place(steps)[0]).toMatchObject({ fontId: 'f2', matrix: [20, 0, 0, 20, 0, 0] });
    expect(place([...steps, ['setGState', [['ca', 0]]], show('B')])).toHaveLength(1);
  });

  it('leaves out text that does not print', () => {
    expect(place([...start, ['setTextRenderingMode', 3], show('A')])).toEqual([]);
    expect(place([...start, ['setTextRenderingMode', 7], show('A')])).toEqual([]);
    expect(place([['beginText'], ['setFont', 'f1', 0], show('A')])).toEqual([]);
  });

  describe('outlines drawn around letters', () => {
    const outline = (steps: Step[]) => place([...start, ...steps, show('A')])[0]?.outlineMm;
    const black: Step = ['setFillRGBColor', '#000000'];
    const red: Step = ['setStrokeRGBColor', '#ff0000'];

    it('add their width when they have the colour of the letter', () => {
      expect(
        outline([
          ['setLineWidth', 0.4],
          ['setTextRenderingMode', 2],
        ]),
      ).toBeCloseTo(0.4, 10);
      expect(
        outline([['setGState', [['LW', 0.3]]], black, ['setTextRenderingMode', 6]]),
      ).toBeCloseTo(0.3, 10);
    });

    it('take their width away when they have another colour', () => {
      expect(outline([['setLineWidth', 0.4], red, ['setTextRenderingMode', 2]])).toBeCloseTo(
        -0.4,
        10,
      );
      const gradient: Step = ['setFillColorN', 'Shading', 'p1'];
      expect(outline([['setLineWidth', 0.4], gradient, ['setTextRenderingMode', 2]])).toBeCloseTo(
        -0.4,
        10,
      );
    });

    it('add their width when only the outline is drawn', () => {
      expect(outline([['setLineWidth', 0.4], red, ['setTextRenderingMode', 1]])).toBeCloseTo(
        0.4,
        10,
      );
    });

    it('grow with the page but not with the text size', () => {
      const steps: Step[] = [
        ['transform', 3, 0, 0, 3, 0, 0],
        ['setLineWidth', 0.4],
        ['setTextRenderingMode', 2],
        ['setTextMatrix', 5, 0, 0, 5, 0, 0],
      ];
      expect(outline(steps)).toBeCloseTo(1.2, 10);
    });

    it('do not count when they are not drawn', () => {
      expect(outline([['setLineWidth', 0.4]])).toBe(0);
      const clear: Step = ['setGState', [['CA', 0]]];
      expect(outline([['setLineWidth', 0.4], clear, ['setTextRenderingMode', 2]])).toBe(0);
    });
  });

  it('leaves out hidden layers, including parts inside them', () => {
    const steps: Step[] = [
      ...start,
      ['beginMarkedContentProps', 'OC', 'hidden'],
      ['beginMarkedContent', 'Span'],
      show('A'),
      ['endMarkedContent'],
      ['endMarkedContent'],
      ['beginMarkedContentProps', 'OC', 'shown'],
      show('B'),
      ['endMarkedContent'],
      ['beginMarkedContentProps', 'Span', 'hidden'],
      show('C'),
      ['endMarkedContent'],
    ];
    expect(place(steps).map((glyph) => glyph.text)).toEqual(['B', 'C']);
  });

  it.each([
    [{ isEmbedded: false }, 'font-not-embedded'],
    [{ name: 'ABCDEF+KrutiDev010' }, 'legacy-hindi-font'],
    [{ name: 'Kruti Dev 010 Bold' }, 'legacy-hindi-font'],
    [{ name: 'DevLys-010' }, 'legacy-hindi-font'],
    [{ isType3: true }, 'unknown-letters'],
    [{ isVertical: true }, 'unknown-letters'],
    [{ name: 'NotoSansDevanagari' }, undefined],
  ])('font %o: %s', (font, reason) => {
    expect(place([...start, show('A')], font)[0]?.reason).toBe(reason);
  });

  it('does not trust a letter that is only its number in the font', () => {
    const glyph = {
      fontChar: 'x',
      unicode: 'A',
      width: 500,
      isSpace: false,
      isInFont: true,
      originalCharCode: 65,
    };
    const steps: Step[] = [...start, ['showText', [glyph]]];
    expect(place(steps, { isComposite: true })[0]?.text).toBe('');
    expect(place(steps)[0]?.text).toBe('A');
  });

  it('trusts such a letter when the font names its others in the same script', () => {
    const coded = (...pairs: [letter: string, code: number][]): Step => [
      'showText',
      pairs.map(([unicode, originalCharCode]) => ({
        fontChar: 'x',
        unicode,
        width: 500,
        isSpace: false,
        isInFont: true,
        originalCharCode,
      })),
    ];
    const read = (step: Step) =>
      place([...start, step], { isComposite: true }).map((glyph) => glyph.text);
    // The 55th letter of a font can happen to be "7", which is also character 55.
    expect(read(coded(['7', 55], ['M', 3]))).toEqual(['7', 'M']);
    // Joined Hindi letters often have no name, so "7" is more likely to be one of those.
    expect(read(coded(['7', 55], ['क', 3]))).toEqual(['', 'क']);
    // Characters that a plain English font would not number this way stay unnamed.
    expect(read(coded(['\u0237', 0x237], ['M', 3]))).toEqual(['', 'M']);
  });

  it('gives no outline to a letter the font lacks, which is never drawn', () => {
    const [space] = letters(' ');
    const steps: Step[] = [...start, ['showText', [{ ...space, isInFont: false }]], show('A')];
    expect(place(steps).map((glyph) => glyph.fontChar)).toEqual(['', 'A']);
  });

  it('gives no name to private characters', () => {
    expect(place([...start, show('\ue001')])[0]?.text).toBe('');
  });
});

describe('groupIntoLines', () => {
  const lines = (steps: Step[]) =>
    groupIntoLines(place([...start, ...steps])).map((line) =>
      line.map((glyph) => glyph.text).join(''),
    );

  it('joins pieces on one baseline and adds the space between words', () => {
    expect(lines([show('MRP'), ['moveText', 19, 0], show('Rs')])).toEqual(['MRP Rs']);
    expect(lines([show('MR'), ['moveText', 10, 0], show('P')])).toEqual(['MRP']);
    expect(lines([show('MRP '), ['moveText', 24, 0], show('Rs')])).toEqual(['MRP Rs']);
  });

  it('separates other lines, columns, angles and overprinted text', () => {
    expect(lines([show('A'), ['moveText', 5, -4], show('B')])).toEqual(['A', 'B']);
    expect(lines([show('A'), ['moveText', 40, 0], show('B')])).toEqual(['A', 'B']);
    expect(lines([show('A'), ['setTextMatrix', 0, 1, -1, 0, 5, 0], show('B')])).toEqual(['A', 'B']);
    expect(lines([show('ABC'), ['moveText', 0, 0], show('ABC')])).toEqual(['ABC', 'ABC']);
  });

  it('does not join text squashed to nothing', () => {
    expect(lines([['setHScale', 0], show('AB')])).toEqual(['A', 'B']);
  });
});
