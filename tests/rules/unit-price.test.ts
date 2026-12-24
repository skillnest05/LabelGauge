import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { isUnitPriceCorrect } from '../../src/core/rules';
import type { LabelFields, QuantityKind, QuantityUnit } from '../../src/core/rules';
import { findingsFor, goodLabel, present, quantity, verdictOf } from './helpers';

function check(
  [kind, amountMilli, unitShown]: [QuantityKind, number, QuantityUnit],
  mrpPaise: number,
  unitPrice: [number, QuantityUnit] | 'missing' | 'unknown',
) {
  const shown: LabelFields['unitPrice'] =
    typeof unitPrice === 'string'
      ? { state: unitPrice }
      : present({ paise: unitPrice[0], per: unitPrice[1] });
  const facts = goodLabel({
    netQuantity: present(quantity({ kind, amountMilli, unitShown })),
    mrp: present({ paise: mrpPaise, saysInclusiveOfAllTaxes: true }),
    unitPrice: shown,
  });
  return verdictOf(facts, 'LG-10');
}

describe('LG-10 unit price, rule 6(11)', () => {
  it('passes Rs 0.25 per g for 500 g at Rs 125', () => {
    expect(check(['mass', 500_000, 'g'], 12_500, [25, 'g'])).toBe('pass');
  });

  it('rounds to the nearest paisa: 300 g at Rs 100 is Rs 0.33 per g', () => {
    expect(check(['mass', 300_000, 'g'], 10_000, [33, 'g'])).toBe('pass');
    expect(check(['mass', 300_000, 'g'], 10_000, [34, 'g'])).toBe('fail');
    expect(check(['mass', 300_000, 'g'], 10_000, [32, 'g'])).toBe('fail');
  });

  it('needs per kg above 1 kg, per litre above 1 L and per metre above 1 m', () => {
    expect(check(['mass', 2_000_000, 'kg'], 50_000, [25_000, 'kg'])).toBe('pass');
    expect(check(['mass', 2_000_000, 'kg'], 50_000, [25, 'g'])).toBe('fail');
    expect(check(['volume', 5_000_000, 'L'], 50_000, [10_000, 'L'])).toBe('pass');
    expect(check(['length', 1_000_000, 'm'], 50_000, [5_000, 'm'])).toBe('pass');
  });

  it('needs per ml below 1 L and per cm below 1 m', () => {
    expect(check(['volume', 250_000, 'ml'], 10_000, [40, 'ml'])).toBe('pass');
    expect(check(['volume', 250_000, 'ml'], 10_000, [40_000, 'L'])).toBe('fail');
    expect(check(['length', 50_000, 'cm'], 10_000, [200, 'cm'])).toBe('pass');
  });

  it('shows the correct price, rounded to the nearest paisa', () => {
    const facts = goodLabel({
      netQuantity: present(quantity({ amountMilli: 300_000 })),
      mrp: present({ paise: 20_000, saysInclusiveOfAllTaxes: true }),
      unitPrice: present({ paise: 60, per: 'g' }),
    });
    expect(findingsFor(facts, 'LG-10')[0]).toMatchObject({
      expected: 'Rs 0.67 per g',
      actual: 'Rs 0.60 per g',
    });
  });

  it('fails a price per 100 g', () => {
    expect(check(['mass', 500_000, 'g'], 12_500, [2_500, 'other'])).toBe('fail');
  });

  it('checks the price per piece', () => {
    expect(check(['count', 4_000, 'piece'], 10_000, [2_500, 'piece'])).toBe('pass');
    expect(check(['count', 4_000, 'piece'], 10_000, 'missing')).toBe('fail');
  });

  it('is not needed when it would equal the MRP, as with a single piece', () => {
    expect(check(['count', 1_000, 'piece'], 10_000, 'missing')).toBe('not-applicable');
  });

  it('still checks an unneeded unit price when one is printed', () => {
    expect(check(['count', 1_000, 'piece'], 10_000, [9_000, 'piece'])).toBe('fail');
  });

  it('asks for review at exactly 1 kg, which the rule does not mention', () => {
    expect(check(['mass', 1_000_000, 'kg'], 50_000, 'missing')).toBe('review');
    expect(check(['mass', 1_000_000, 'kg'], 50_000, [50_000, 'kg'])).toBe('review');
    expect(check(['mass', 1_000_000, 'kg'], 50_000, [50, 'g'])).toBe('review');
  });

  it('still fails wrong maths at exactly 1 kg', () => {
    expect(check(['mass', 1_000_000, 'kg'], 50_000, [40_000, 'kg'])).toBe('fail');
  });

  it('asks for review when the correct price rounds to Rs 0.00', () => {
    expect(check(['mass', 900_000, 'g'], 100, [0, 'g'])).toBe('review');
  });

  it('fails when missing and asks for review when unconfirmed', () => {
    expect(check(['mass', 500_000, 'g'], 12_500, 'missing')).toBe('fail');
    expect(check(['mass', 500_000, 'g'], 12_500, 'unknown')).toBe('review');
  });

  it('cannot check the maths without the MRP or quantity', () => {
    expect(verdictOf(goodLabel({ mrp: { state: 'missing' } }), 'LG-10')).toBe('review');
    expect(verdictOf(goodLabel({ netQuantity: { state: 'unknown' } }), 'LG-10')).toBe('review');
  });

  it('fails a missing unit price even when the MRP is unconfirmed', () => {
    const facts = goodLabel({ mrp: { state: 'unknown' }, unitPrice: { state: 'missing' } });
    expect(verdictOf(facts, 'LG-10')).toBe('fail');
  });
});

describe('isUnitPriceCorrect', () => {
  it('accepts exactly the prices within half a paisa', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100_000_000 }),
        fc.integer({ min: 1, max: 999_999 }),
        fc.integer({ min: 0, max: 200_000 }),
        (mrpPaise, amountMilli, shownPaise) => {
          const q = quantity({ amountMilli });
          const errorTimesAmount =
            BigInt(shownPaise) * BigInt(amountMilli) - BigInt(mrpPaise) * 1000n;
          const size = errorTimesAmount < 0n ? -errorTimesAmount : errorTimesAmount;
          expect(isUnitPriceCorrect(mrpPaise, q, { paise: shownPaise, per: 'g' })).toBe(
            size * 2n <= BigInt(amountMilli),
          );
        },
      ),
    );
  });

  it('always accepts the correctly rounded price', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10_000_000 }),
        fc.integer({ min: 11, max: 999 }),
        (mrpPaise, grams) => {
          const q = quantity({ amountMilli: grams * 1000 });
          expect(
            isUnitPriceCorrect(mrpPaise, q, { paise: Math.round(mrpPaise / grams), per: 'g' }),
          ).toBe(true);
        },
      ),
    );
  });

  it('rejects a unit from another kind of quantity', () => {
    expect(isUnitPriceCorrect(12_500, quantity(), { paise: 25, per: 'ml' })).toBe(false);
  });

  it('stays exact for very large amounts', () => {
    const q = quantity({ amountMilli: 3_000_000_000 });
    expect(
      isUnitPriceCorrect(9_007_199_254_740_990, q, { paise: 3_002_399_751_580, per: 'kg' }),
    ).toBe(true);
    expect(
      isUnitPriceCorrect(9_007_199_254_740_990, q, { paise: 3_002_399_751_581, per: 'kg' }),
    ).toBe(false);
  });
});
