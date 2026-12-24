import { describe, expect, it } from 'vitest';
import { lettersFrom, type MeasuredGlyph } from '../../src/core/measure/letters';

const glyph = (text: string, heightMm = 3, widthMm = 2): MeasuredGlyph => ({
  text,
  size: { heightMm, widthMm },
});

describe('lettersFrom', () => {
  it('finds the shortest digit, capital, lowercase and Hindi letter', () => {
    const glyphs = [
      glyph('1', 3),
      glyph('2', 2.9),
      glyph('A', 3.1),
      glyph('b', 3.2),
      glyph('x', 2.2),
      glyph('क', 2.7),
    ];
    expect(lettersFrom(glyphs)).toMatchObject({
      state: 'measured',
      digitsMm: 2.9,
      capitalsMm: 3.1,
      lowercaseMm: 2.2,
      otherScriptsMm: 2.7,
    });
  });

  it('keeps Hindi digits with Hindi letters, because ० is short by design', () => {
    const letters = lettersFrom([glyph('५', 2.9), glyph('०', 1.6), glyph('5', 3)]);
    expect(letters).toMatchObject({ digitsMm: 3, otherScriptsMm: 1.6 });
  });

  it('ignores punctuation, symbols and spaces, however small', () => {
    const glyphs = [glyph('5'), glyph('.', 0.3), glyph('₹', 1), glyph('।', 1), { text: ' ' }];
    expect(lettersFrom(glyphs)).toMatchObject({ digitsMm: 3 });
  });

  it('ignores vowel signs, and letters made taller by them', () => {
    const glyphs = [
      glyph('न', 2.7),
      glyph('ा', 1),
      glyph('ि', 1),
      glyph('कि', 4),
      glyph('र्', 0.8),
      glyph('्र', 0.7),
    ];
    expect(lettersFrom(glyphs)).toMatchObject({ otherScriptsMm: 2.7 });
  });

  it('keeps a half letter, which has full height', () => {
    expect(lettersFrom([glyph('न', 2.7), glyph('क्', 2.6)])).toMatchObject({ otherScriptsMm: 2.6 });
  });

  it('ignores accented letters, whose height includes the accent', () => {
    expect(lettersFrom([glyph('E', 3), glyph('É', 2)])).toMatchObject({ capitalsMm: 3 });
  });

  it('counts a narrow capital J with the letters that can only be reviewed', () => {
    const glyphs = [
      { text: 'J', size: { widthMm: 0.9, heightMm: 3.2 } },
      { text: 'A', size: { widthMm: 1.6, heightMm: 2.5 } },
    ];
    expect(lettersFrom(glyphs)).toMatchObject({
      narrowest: { widthMm: 1.6, heightMm: 2.5 },
      narrowestOther: { widthMm: 0.9, heightMm: 3.2 },
    });
  });

  it('finds the narrowest letter, leaving out 1, i, I, l and j', () => {
    const glyphs = [
      glyph('1', 3, 0.5),
      glyph('I', 3, 0.3),
      glyph('l', 3, 0.3),
      glyph('8', 3, 1.5),
      glyph('E', 3, 1.4),
    ];
    expect(lettersFrom(glyphs)).toMatchObject({ narrowest: { widthMm: 1.4, heightMm: 3 } });
    const others = [glyph('i', 3, 0.4), glyph('j', 3, 0.6), glyph('१', 3, 0.4), glyph('t', 2.5, 1)];
    expect(lettersFrom(others)).toMatchObject({ narrowestOther: { widthMm: 1, heightMm: 2.5 } });
    expect(lettersFrom(others)).not.toHaveProperty('narrowest');
  });

  it('treats a joined "fi" as lowercase', () => {
    expect(lettersFrom([glyph('fi', 3)])).toMatchObject({ lowercaseMm: 3 });
  });

  it('says why when a letter has no outline', () => {
    const glyphs = [glyph('5'), { text: '6', reason: 'font-not-embedded' as const }];
    expect(lettersFrom(glyphs)).toEqual({ state: 'unmeasurable', reason: 'font-not-embedded' });
  });

  it('is not put off by a missing outline on a space or full stop', () => {
    const glyphs = [glyph('5'), { text: '.', reason: 'unknown-letters' as const }];
    expect(lettersFrom(glyphs)).toMatchObject({ digitsMm: 3 });
  });

  it('refuses English text with a letter it cannot name', () => {
    expect(lettersFrom([glyph('5'), glyph('', 1)])).toEqual({
      state: 'unmeasurable',
      reason: 'unknown-letters',
    });
  });

  it('allows unnamed shapes in Hindi, where joined letters often have no name', () => {
    expect(lettersFrom([glyph('श', 2.7), glyph('', 3.4)])).toMatchObject({ otherScriptsMm: 2.7 });
  });

  it('reports text without letters', () => {
    expect(lettersFrom([glyph('--')])).toEqual({ state: 'unmeasurable', reason: 'no-letters' });
    expect(lettersFrom([])).toEqual({ state: 'unmeasurable', reason: 'no-letters' });
  });
});
