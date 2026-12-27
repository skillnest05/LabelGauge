import { describe, expect, it } from 'vitest';
import type { LabelFacts, LabelFields, Product } from '../../src/core/rules';
import { findingsFor, goodLabel, present, verdictOf } from './helpers';

const missing = { state: 'missing' } as const;
const unknown = { state: 'unknown' } as const;

describe('LG-20 dimensions, rules 6(1)(f) and 14 to 17', () => {
  const sized = (
    dimensions: LabelFields['dimensions'],
    product: Partial<Product> = {},
    rest: Partial<LabelFacts> = {},
  ) => goodLabel({ dimensions }, { sizeMatters: true, ...product }, rest);

  it.each([
    '90 cm x 100 cm',
    'Size: 228 × 254 cm',
    '1.5m x 2m',
    '300 mm wide, 72 metres long',
    'आकार ९० cm',
  ])('passes %s', (text) => {
    expect(verdictOf(sized(present({ text })), 'LG-20')).toBe('pass');
  });

  it.each(['King size', '', 'XL'])('fails "%s", which gives no size', (text) => {
    expect(verdictOf(sized(present({ text })), 'LG-20')).toBe('fail');
  });

  it.each(['90 x 100 in', '6 ft x 6 ft', '90 x 100', '12 items'])(
    'asks for review of %s, which is not in centimetres or metres',
    (text) => {
      expect(verdictOf(sized(present({ text })), 'LG-20')).toBe('review');
    },
  );

  it('fails when they are needed and missing, and asks when nobody knows', () => {
    expect(verdictOf(sized(missing), 'LG-20')).toBe('fail');
    expect(verdictOf(sized(unknown), 'LG-20')).toBe('review');
    expect(verdictOf(sized(missing, { sizeMatters: null }), 'LG-20')).toBe('review');
    expect(verdictOf(sized(missing, { sizeMatters: false }), 'LG-20')).toBe('not-applicable');
  });

  it('lets electronics keep them behind a QR code', () => {
    const product = { category: 'electronic', hasQrForDetails: true } as const;
    expect(verdictOf(sized(missing, product), 'LG-20')).toBe('pass');
    expect(verdictOf(sized(missing, { category: 'electronic' }), 'LG-20')).toBe('fail');
  });

  it('is needed on a listing too', () => {
    const listing = { source: 'listing', panel: null } as const;
    expect(findingsFor(sized(missing, {}, listing), 'LG-20')).toMatchObject([
      { verdict: 'fail', clause: 'Rule 6(10) and 6(1)(f)' },
    ]);
  });
});

describe('LG-21 best before, rule 6(1)(da)', () => {
  const kept = (
    bestBefore: LabelFields['bestBefore'],
    product: Partial<Product> = {},
    rest: Partial<LabelFacts> = {},
  ) => goodLabel({ bestBefore }, { goesOff: true, ...product }, rest);

  it.each([
    'Best before 12/11/2027',
    'USE BY 12 NOV 2027',
    'Best Before: 5-Jan-28',
    'Use by 2027-11-12',
    'Best before November 12, 2027',
    'BB 12.11.27',
    'Best before 12NOV2027',
  ])('passes %s', (text) => {
    expect(verdictOf(kept(present({ text })), 'LG-21')).toBe('pass');
  });

  it.each([
    'Best before 11/2027',
    'Best before NOV 2027',
    'Best before 24 months from manufacture',
    'Best before 99/99/2027',
  ])('asks for review of %s, which has no full date', (text) => {
    expect(verdictOf(kept(present({ text })), 'LG-21')).toBe('review');
  });

  it('fails when it is needed and missing, and asks when nobody knows', () => {
    expect(verdictOf(kept(missing), 'LG-21')).toBe('fail');
    expect(verdictOf(kept(present({ text: 'See crimp' })), 'LG-21')).toBe('review');
    expect(verdictOf(kept(present({ text: ' ' })), 'LG-21')).toBe('fail');
    expect(verdictOf(kept(unknown), 'LG-21')).toBe('review');
    expect(verdictOf(kept(missing, { goesOff: null }), 'LG-21')).toBe('review');
    expect(verdictOf(kept(missing, { goesOff: false }), 'LG-21')).toBe('not-applicable');
  });

  it.each(['food', 'cosmetic', 'electronic'] as const)('does not apply to %s', (category) => {
    expect(verdictOf(kept(missing, { category }), 'LG-21')).toBe('not-applicable');
    expect(verdictOf(kept(missing, { category, goesOff: null }), 'LG-21')).toBe('not-applicable');
  });

  it('is not failed on a listing, where it differs from pack to pack', () => {
    const listing = { source: 'listing', panel: null } as const;
    expect(verdictOf(kept(missing, {}, listing), 'LG-21')).toBe('review');
  });
});

describe('the letters of these two', () => {
  const small = { state: 'measured', digitsMm: 1, capitalsMm: 1 } as const;

  it('must be large enough where the detail is needed', () => {
    const facts = goodLabel(
      {
        dimensions: present({ text: '90 cm x 100 cm' }, small),
        bestBefore: present({ text: 'Best before 12/11/2027' }, small),
      },
      { sizeMatters: true, goesOff: true },
    );
    const failed = findingsFor(facts, 'LG-12').filter(({ verdict }) => verdict === 'fail');
    expect(failed.map(({ field }) => field)).toEqual(['dimensions', 'bestBefore']);
    facts.product.sizeMatters = facts.product.goesOff = false;
    expect(verdictOf(facts, 'LG-12')).toBe('pass');
  });
});
