import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { minimumLetterHeightMm, panelAreaMm2 } from '../../src/core/rules';
import type { Letters, Panel } from '../../src/core/rules';
import { findingsFor, goodLabel, goodLetters, present, quantity, verdictOf } from './helpers';

const mrp = { paise: 12_500, saysInclusiveOfAllTaxes: true, contrastRatio: 12 };
const measured = (sizes: Omit<Extract<Letters, { state: 'measured' }>, 'state'>): Letters => ({
  state: 'measured',
  narrowest: { widthMm: 2, heightMm: 3 },
  ...sizes,
});

describe('panel area, rule 7(4)', () => {
  it.each([
    [{ shape: 'box', heightMm: 120, widthMm: 90 }, 10_800],
    [{ shape: 'cylinder', heightMm: 100, circumferenceMm: 200 }, 8_000],
    [{ shape: 'other', totalSurfaceMm2: 30_000 }, 12_000],
  ] as const)('case %#', (panel, expected) => {
    expect(panelAreaMm2({ marking: 'printed', ...panel })).toBe(expected);
  });
});

describe('minimum letter height, rule 7(2) Table I', () => {
  it.each([
    [5_000, 1, 2],
    [5_001, 1.5, 3],
    [10_000, 1.5, 3],
    [10_001, 2.5, 4],
    [50_000, 2.5, 4],
    [50_001, 4, 6],
    [250_000, 4, 6],
    [250_001, 6, 6],
  ])('%d mm2 needs %d mm printed and %d mm moulded', (area, printed, moulded) => {
    expect(minimumLetterHeightMm(area, 'printed')).toBe(printed);
    expect(minimumLetterHeightMm(area, 'moulded')).toBe(moulded);
  });

  it('treats a panel of exactly 50, 100, 500 or 2500 cm2 as inside the smaller size', () => {
    for (const [limit, needed] of [
      [5_000, 1],
      [10_000, 1.5],
      [50_000, 2.5],
      [250_000, 4],
    ] as const) {
      for (let tenths = 100; tenths < 8_000; tenths++) {
        const otherTenths = (limit * 100) / tenths;
        if (!Number.isInteger(otherTenths)) continue;
        const area = panelAreaMm2({
          marking: 'printed',
          shape: 'box',
          heightMm: tenths / 10,
          widthMm: otherTenths / 10,
        });
        expect(minimumLetterHeightMm(area, 'printed')).toBe(needed);
      }
    }
  });

  it('never asks for smaller letters on a larger panel', () => {
    const area = fc.integer({ min: 1, max: 1_000_000 });
    fc.assert(
      fc.property(
        area,
        area,
        fc.constantFrom<Panel['marking']>('printed', 'moulded'),
        (a, b, marking) => {
          expect(minimumLetterHeightMm(Math.max(a, b), marking)).toBeGreaterThanOrEqual(
            minimumLetterHeightMm(Math.min(a, b), marking),
          );
        },
      ),
    );
  });
});

describe('LG-12 letter height', () => {
  const check = (letters: Letters, product = {}) =>
    verdictOf(goodLabel({ mrp: present(mrp, letters) }, product), 'LG-12');

  it('passes above the limit and fails below it', () => {
    expect(check(measured({ digitsMm: 2.531 }))).toBe('pass');
    expect(check(measured({ digitsMm: 2.469 }))).toBe('fail');
    expect(check(measured({ digitsMm: 3, capitalsMm: 2 }))).toBe('fail');
  });

  it('asks for review within 0.03 mm of the limit, the measuring error', () => {
    expect(check(measured({ digitsMm: 2.53 }))).toBe('review');
    expect(check(measured({ digitsMm: 2.5 }))).toBe('review');
    expect(check(measured({ digitsMm: 2.47 }))).toBe('review');
  });

  it('asks for review when only lowercase or Hindi letters are short', () => {
    expect(check(measured({ digitsMm: 3, lowercaseMm: 2 }))).toBe('review');
    expect(check(measured({ digitsMm: 3, otherScriptsMm: 2 }))).toBe('review');
  });

  it('asks for review when letters could not be measured', () => {
    expect(check({ state: 'unmeasurable' })).toBe('review');
    expect(check({ state: 'measured' })).toBe('review');
    const facts = goodLabel({ mrp: { state: 'present', value: mrp } });
    expect(verdictOf(facts, 'LG-12')).toBe('review');
  });

  it.each([
    ['font-not-embedded', /font is not embedded/],
    ['legacy-hindi-font', /older Hindi font/],
    ['unknown-letters', /which letters/],
    ['no-letters', /no letters/],
  ] as const)('explains why letters could not be measured: %s', (reason, message) => {
    const facts = goodLabel({ mrp: present(mrp, { state: 'unmeasurable', reason }) });
    expect(findingsFor(facts, 'LG-12').find((f) => f.verdict === 'review')?.message).toMatch(
      message,
    );
  });

  it('says once that a photo does not show sizes, not for every detail', () => {
    const letters = { state: 'unmeasurable', reason: 'photo' } as const;
    const facts = goodLabel();
    for (const field of Object.values(facts.fields)) {
      if (field.state === 'present') field.letters = letters;
    }
    for (const rule of ['LG-12', 'LG-13'] as const) {
      expect(findingsFor(facts, rule)).toMatchObject([
        { verdict: 'review', message: expect.stringContaining('photo does not show real sizes') },
      ]);
    }
    // A detail that was measured in another way is still checked.
    facts.fields.mrp = present(mrp, measured({ digitsMm: 1 }));
    expect(findingsFor(facts, 'LG-12').some(({ verdict }) => verdict === 'fail')).toBe(true);
  });

  it('gives the measured size of a detail that passes too', () => {
    const passed = findingsFor(goodLabel(), 'LG-12').find(({ field }) => field === 'mrp');
    expect(passed).toMatchObject({ expected: 'at least 2.5 mm', actual: '2.7 mm' });
  });

  it('says which detail is too small, its size and the size needed', () => {
    const facts = goodLabel({ mrp: present(mrp, measured({ digitsMm: 1.84 })) });
    const finding = findingsFor(facts, 'LG-12').find((f) => f.verdict === 'fail');
    expect(finding).toMatchObject({ field: 'mrp', expected: 'at least 2.5 mm', actual: '1.84 mm' });
  });

  it('points to the place on the artwork', () => {
    const evidence = { page: 1, box: [10, 20, 30, 4] as [number, number, number, number] };
    const facts = goodLabel({
      mrp: { state: 'present', value: mrp, letters: measured({ digitsMm: 1 }), evidence },
    });
    expect(findingsFor(facts, 'LG-12').find((f) => f.verdict === 'fail')?.evidence).toEqual(
      evidence,
    );
  });

  it('needs taller letters when they are moulded into the pack', () => {
    const panel: Panel = { marking: 'moulded', shape: 'box', heightMm: 120, widthMm: 90 };
    expect(verdictOf(goodLabel({}, {}, { panel }), 'LG-12')).toBe('fail');
  });

  it('checks only the details named in rule 7(5) on food and cosmetics', () => {
    const tiny = measured({ digitsMm: 1, capitalsMm: 1 });
    const name = { commonName: present({ text: 'Soap' }, tiny) };
    expect(verdictOf(goodLabel(name), 'LG-12')).toBe('fail');
    expect(verdictOf(goodLabel(name, { category: 'cosmetic' }), 'LG-12')).toBe('pass');
    expect(check(tiny, { category: 'food' })).toBe('fail');
  });

  it('asks for review of a small unit price on food, which rule 7(5) does not name', () => {
    const facts = goodLabel(
      { unitPrice: present({ paise: 25, per: 'g' }, measured({ digitsMm: 1 })) },
      { category: 'food' },
    );
    expect(verdictOf(facts, 'LG-12')).toBe('review');
  });

  it('ignores small text in details the rules do not require', () => {
    const facts = goodLabel({
      countryOfOrigin: present({ text: 'India' }, measured({ capitalsMm: 1 })),
    });
    expect(verdictOf(facts, 'LG-12')).toBe('pass');
  });

  it('checks the size of the details each product needs', () => {
    const tiny = measured({ capitalsMm: 1 });
    const party = present({ name: 'Asha', address: '7 Marine Lines, Mumbai 400020' }, tiny);
    const madeOn = present({ month: 11, year: 2026 }, tiny);

    expect(verdictOf(goodLabel({ importer: party }), 'LG-12')).toBe('pass');
    expect(verdictOf(goodLabel({ importer: party }, { imported: true }), 'LG-12')).toBe('fail');
    expect(verdictOf(goodLabel({ packer: party }), 'LG-12')).toBe('pass');
    expect(verdictOf(goodLabel({ packer: party }, { packedByAnotherCompany: true }), 'LG-12')).toBe(
      'fail',
    );
    const importedAndRepacked = { imported: true, packedByAnotherCompany: true };
    expect(verdictOf(goodLabel({ packer: party }, importedAndRepacked), 'LG-12')).toBe('pass');
    expect(verdictOf(goodLabel({ madeOn }), 'LG-12')).toBe('fail');
    expect(verdictOf(goodLabel({ madeOn }, { special: 'incense-sticks' }), 'LG-12')).toBe('pass');
  });

  it('never turns a pass into a fail when the letters grow', () => {
    const size = fc.double({ min: 0.1, max: 20, noNaN: true });
    const rank = { fail: 0, review: 1, pass: 2, 'not-applicable': 3 };
    fc.assert(
      fc.property(size, size, (a, b) => {
        const small = check(measured({ digitsMm: Math.min(a, b) }));
        const large = check(measured({ digitsMm: Math.max(a, b) }));
        expect(rank[large]).toBeGreaterThanOrEqual(rank[small]);
      }),
    );
  });
});

describe('LG-13 letter width', () => {
  const check = (widthMm: number, heightMm = 3) =>
    verdictOf(
      goodLabel({ mrp: present(mrp, measured({ digitsMm: 3, narrowest: { widthMm, heightMm } })) }),
      'LG-13',
    );

  it('needs a width of at least one third of the height', () => {
    expect(check(1.04)).toBe('pass');
    expect(check(1)).toBe('review');
    expect(check(0.96)).toBe('fail');
  });

  it('asks for review, never a fail, when only lowercase or Hindi letters are narrow', () => {
    const narrow = { widthMm: 0.5, heightMm: 3 };
    const wide = { widthMm: 2, heightMm: 3 };
    const check = (letters: Letters) =>
      verdictOf(goodLabel({ mrp: present(mrp, letters) }), 'LG-13');
    expect(check(measured({ narrowest: wide, narrowestOther: narrow }))).toBe('review');
    expect(check(measured({ narrowest: narrow, narrowestOther: narrow }))).toBe('fail');
    expect(check(measured({ narrowest: wide, narrowestOther: wide }))).toBe('pass');
    expect(check({ state: 'measured', lowercaseMm: 3, narrowestOther: wide })).toBe('pass');
  });

  it('asks for review when no width was measured', () => {
    const facts = goodLabel({ mrp: present(mrp, { state: 'measured', digitsMm: 3 }) });
    expect(verdictOf(facts, 'LG-13')).toBe('review');
  });
});

describe('LG-14 clear space around the quantity', () => {
  it.each([
    ['Net Quantity: 3 m Flexible and safe', 'length', 'review'],
    ['Net Wt. 500 g', 'mass', 'pass'],
    ['Net Wt. 500 g e', 'mass', 'pass'],
    ['4 x 125 g = 500 g', 'mass', 'pass'],
    ['Net Wt. 500 g (4 x 125 g)', 'mass', 'pass'],
    ['Net Wt. 500 g when packed', 'mass', 'pass'],
    ['Contents: 10 N tea bags', 'count', 'pass'],
  ] as const)('looks for other words right after the quantity in "%s"', (text, kind, verdict) => {
    const clearSpace = { aboveMm: 9, belowMm: 9, leftMm: 9, rightMm: 9 };
    const label = goodLabel({ netQuantity: present(quantity({ text, kind, clearSpace })) });
    expect(verdictOf(label, 'LG-14')).toBe(verdict);
  });

  type Space = NonNullable<ReturnType<typeof quantity>['clearSpace']>;
  const check = (changes: Partial<Space>, letters = goodLetters) => {
    const clearSpace = { aboveMm: 5, belowMm: 5, leftMm: 8, rightMm: 8, ...changes };
    return verdictOf(
      goodLabel({ netQuantity: present(quantity({ clearSpace }), letters) }),
      'LG-14',
    );
  };

  it('needs one numeral height above and below, for 3 mm numerals', () => {
    expect(check({ aboveMm: 3.04 })).toBe('pass');
    expect(check({ aboveMm: 3 })).toBe('review');
    expect(check({ belowMm: 2.9 })).toBe('fail');
  });

  it('needs two numeral heights to the left and right', () => {
    expect(check({ leftMm: 6.04 })).toBe('pass');
    expect(check({ leftMm: 5.9 })).toBe('fail');
    expect(check({ rightMm: 4 })).toBe('fail');
  });

  it('accepts blank space up to the panel edge', () => {
    expect(check({ aboveMm: null, belowMm: null, leftMm: null, rightMm: null })).toBe('pass');
  });

  it('asks for review when only a picture is close, but text that is too close still fails', () => {
    expect(check({ hasGraphics: true })).toBe('review');
    expect(check({ hasGraphics: false })).toBe('pass');
    expect(check({ hasGraphics: true, belowMm: 1 })).toBe('fail');
  });

  it('asks for review when space or numerals were not measured', () => {
    expect(check({}, { state: 'unmeasurable' })).toBe('review');
    const withoutSpace = quantity();
    delete withoutSpace.clearSpace;
    expect(verdictOf(goodLabel({ netQuantity: present(withoutSpace) }), 'LG-14')).toBe('review');
  });
});

describe('LG-15 contrast', () => {
  const check = (contrastRatio: number) =>
    verdictOf(goodLabel({ mrp: present({ ...mrp, contrastRatio }) }), 'LG-15');

  it('passes at 4.5:1 and asks for review below it, because the rule gives no number', () => {
    expect(check(4.5)).toBe('pass');
    expect(check(4.49)).toBe('review');
    expect(check(1)).toBe('review');
  });

  it('asks for review when contrast was not measured', () => {
    expect(
      verdictOf(goodLabel({ mrp: present({ paise: 1, saysInclusiveOfAllTaxes: true }) }), 'LG-15'),
    ).toBe('review');
  });

  it('does not apply to moulded text', () => {
    const panel: Panel = { marking: 'moulded', shape: 'box', heightMm: 120, widthMm: 90 };
    expect(verdictOf(goodLabel({}, {}, { panel }), 'LG-15')).toBe('not-applicable');
  });
});

describe('sizes from a photo', () => {
  const letters = (digitsMm: number): Letters => ({ state: 'measured', digitsMm, errorMm: 0.25 });
  const heightOf = (digitsMm: number) =>
    findingsFor(goodLabel({ mrp: present(mrp, letters(digitsMm)) }), 'LG-12').find(
      ({ field }) => field === 'mrp',
    );

  it('passes or fails only outside the margin of error', () => {
    expect(heightOf(2.8)).toMatchObject({ verdict: 'pass', actual: 'about 2.8 mm' });
    expect(heightOf(2.6)?.verdict).toBe('review');
    expect(heightOf(2.4)?.verdict).toBe('review');
    expect(heightOf(2.2)?.verdict).toBe('fail');
  });

  it('never fails a narrow letter, which may have been read wrongly', () => {
    const narrow = { ...letters(3), narrowest: { widthMm: 0.3, heightMm: 3 } } as Letters;
    const facts = goodLabel({ mrp: present(mrp, narrow) });
    expect(findingsFor(facts, 'LG-13').find(({ field }) => field === 'mrp')?.verdict).toBe(
      'review',
    );
  });
});

describe('letter height on a photo when nobody measured the panel', () => {
  const onPhoto = (letters: Letters) =>
    findingsFor(
      goodLabel({ mrp: present(mrp, letters) }, {}, { source: 'photo', panel: null }),
      'LG-12',
    ).find(({ field }) => field === 'mrp');

  it.each([
    [0.6, 'fail'],
    [1, 'review'],
    [3, 'review'],
    [6, 'review'],
    [8, 'pass'],
  ] as const)('gives letters of %d mm a %s', (digitsMm, verdict) => {
    expect(onPhoto(measured({ digitsMm, errorMm: 0.1 }))?.verdict).toBe(verdict);
  });

  it('says what would settle it', () => {
    expect(onPhoto(measured({ digitsMm: 3, errorMm: 0.1 }))).toMatchObject({
      message: 'Enter the size of the main panel to check the letters in the MRP.',
      expected: '1 mm to 6 mm, by the size of the panel',
    });
  });

  it('never fails or passes letters without a size', () => {
    expect(onPhoto(measured({}))?.verdict).toBe('review');
  });
});
