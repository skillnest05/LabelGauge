import { describe, expect, it } from 'vitest';
import { placementFrom, type FieldName } from '../../src/core/rules';
import { goodLabel, verdictOf } from './helpers';

describe('LG-18 details kept together, rules 8(1) and 2(h)', () => {
  it.each([
    ['together', 'pass'],
    ['printed-later-apart', 'pass'],
    ['spread', 'fail'],
    [null, 'review'],
  ] as const)('%s gives %s', (placement, verdict) => {
    expect(verdictOf(goodLabel({}, {}, { placement }), 'LG-18')).toBe(verdict);
  });
});

describe('placementFrom', () => {
  const pages = [
    { widthMm: 200, heightMm: 100 },
    { widthMm: 200, heightMm: 100 },
  ];
  const at = (field: FieldName, x: number, y: number, page = 1) => ({
    field,
    evidence: { page, box: [x, y, 30, 3] as [number, number, number, number] },
  });
  const block = [at('maker', 10, 10), at('netQuantity', 10, 20), at('consumerCare', 10, 30)];

  it('sees that every detail is in one place', () => {
    expect(placementFrom([...block, at('mrp', 50, 30), at('madeOn', 50, 20)], pages)).toBe(
      'together',
    );
  });

  it('allows the price and date in a second place, also on another page', () => {
    expect(placementFrom([...block, at('mrp', 150, 80), at('madeOn', 150, 88)], pages)).toBe(
      'printed-later-apart',
    );
    expect(placementFrom([...block, at('mrp', 10, 10, 2), at('madeOn', 10, 20, 2)], pages)).toBe(
      'printed-later-apart',
    );
  });

  it('asks when other details are apart, or there are three places', () => {
    expect(placementFrom([...block, at('importer', 150, 80)], pages)).toBeNull();
    expect(placementFrom([...block, at('mrp', 150, 10), at('madeOn', 150, 88)], pages)).toBeNull();
  });

  it('joins places that a later detail connects', () => {
    const found = [at('maker', 10, 10), at('consumerCare', 10, 50), at('netQuantity', 10, 30)];
    expect(placementFrom(found, pages)).toBe('together');
  });

  it('ignores the product name, and needs three details', () => {
    expect(placementFrom([...block, at('commonName', 170, 90)], pages)).toBe('together');
    expect(placementFrom(block.slice(1), pages)).toBeNull();
  });
});
