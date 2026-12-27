import { describe, expect, it } from 'vitest';
import { findingsFor, goodLabel, present, quantity, verdictOf } from './helpers';

const saying = (otherText: string, rest: Parameters<typeof goodLabel>[2] = {}) =>
  goodLabel({}, {}, { otherText, ...rest });

describe('LG-22 details that contradict each other', () => {
  // The example label was made in November 2026, for Rs 125, with 500 g in it.
  it.each([
    'Best before 10/2026',
    'Use by 31.10.2026',
    'EXPIRY: OCT 2026',
    'Exp. Date 2026-10-31',
    'Best before 05/26',
    'Best before 12 Oct 2026',
  ])('asks about "%s", which is before the product was made', (text) => {
    expect(verdictOf(saying(text), 'LG-22')).toBe('review');
  });

  it.each([
    'Best before 11/2026',
    'Use by 12.05.2028',
    'Best before 24 months from manufacture',
    'Batch 10/2025',
  ])('has nothing to say about "%s"', (text) => {
    expect(verdictOf(saying(text), 'LG-22')).toBe('pass');
  });

  it('fails when the user confirmed both dates', () => {
    const label = (text: string) =>
      goodLabel({ bestBefore: present({ text }) }, { goesOff: true, category: 'general' });
    expect(verdictOf(label('Best before 1/10/2026'), 'LG-22')).toBe('fail');
    expect(verdictOf(label('Best before 1/10/2027'), 'LG-22')).toBe('pass');
    const noDate = goodLabel({ madeOn: { state: 'unknown' } }, {}, { otherText: 'Exp 10/2020' });
    expect(verdictOf(noDate, 'LG-22')).toBe('pass');
  });

  it('asks about a second MRP, but not about the same one or a price per gram', () => {
    expect(findingsFor(saying('M.R.P. Rs. 1,150.00'), 'LG-22')).toMatchObject([
      { verdict: 'review', field: 'mrp', expected: 'Rs 125.00', actual: 'Rs 1150.00' },
    ]);
    expect(verdictOf(saying('MRP (incl. of all taxes): ₹125'), 'LG-22')).toBe('pass');
    expect(verdictOf(saying('MRP per g: ₹0.25 / g'), 'LG-22')).toBe('pass');
    expect(verdictOf(saying('MRP: ₹99', { source: 'listing', panel: null }), 'LG-22')).toBe('pass');
    const unknown = goodLabel({ mrp: { state: 'unknown' } }, {}, { otherText: 'MRP 99' });
    expect(verdictOf(unknown, 'LG-22')).toBe('pass');
  });

  it('asks about a second net quantity of the same kind', () => {
    expect(verdictOf(saying('Net Wt. 450 g'), 'LG-22')).toBe('review');
    expect(verdictOf(saying('Net Quantity: 0.5 kg'), 'LG-22')).toBe('pass');
    expect(verdictOf(saying('Net Vol: 480 ml'), 'LG-22')).toBe('pass');
    const litre = goodLabel(
      { netQuantity: present(quantity({ kind: 'volume', amountMilli: 1_000_000 })) },
      {},
      { otherText: 'Net 900 ml, net 1 L' },
    );
    expect(verdictOf(litre, 'LG-22')).toBe('review');
    const none = goodLabel({ netQuantity: { state: 'missing' } }, {}, { otherText: 'Net 5 g' });
    expect(verdictOf(none, 'LG-22')).toBe('pass');
  });

  it('asks when another country is named on a product that is not called imported', () => {
    expect(verdictOf(saying('MADE IN P.R.C'), 'LG-22')).toBe('review');
    expect(verdictOf(saying('Country of Origin: China'), 'LG-22')).toBe('review');
    expect(verdictOf(saying('Made in India with love'), 'LG-22')).toBe('pass');
    expect(verdictOf(saying('Made in small batches'), 'LG-22')).toBe('pass');
  });

  it('asks when an import says that it is from India', () => {
    const imported = (text: string, otherText = '') =>
      goodLabel({ countryOfOrigin: present({ text }) }, { imported: true }, { otherText });
    expect(verdictOf(imported('India'), 'LG-22')).toBe('review');
    expect(verdictOf(imported('China', 'Proudly made in India'), 'LG-22')).toBe('review');
    expect(verdictOf(imported('China'), 'LG-22')).toBe('pass');
    const unknown = goodLabel({}, { imported: true }, { otherText: 'Made in India' });
    expect(verdictOf(unknown, 'LG-22')).toBe('review');
  });
});

describe('LG-23 misleading claims', () => {
  it.each(['Local taxes extra', 'GST extra', '+ GST', 'Exclusive of all taxes', 'plus taxes'])(
    'fails "%s" on artwork, and asks about it on a photo',
    (text) => {
      expect(verdictOf(saying(text), 'LG-23')).toBe('fail');
      expect(verdictOf(saying(text, { source: 'photo' }), 'LG-23')).toBe('review');
    },
  );

  it.each(['25% extra', '50 g extra free', 'Extra 100 ml', '20% extra quantity'])(
    'asks about "%s"',
    (text) => expect(verdictOf(saying(text), 'LG-23')).toBe('review'),
  );

  it.each([
    '20% extra shine',
    'Inclusive of all taxes',
    'Extra strong',
    '100% cotton',
    'Sugar free',
    'Extra 10% off',
  ])('has nothing to say about "%s"', (text) =>
    expect(verdictOf(saying(text), 'LG-23')).toBe('pass'),
  );

  it('also reads the words of the quantity, and works without one', () => {
    const netQuantity = present(quantity({ text: 'Net Qty 500 g (100 g extra)' }));
    expect(verdictOf(goodLabel({ netQuantity }), 'LG-23')).toBe('review');
    expect(verdictOf(goodLabel({ netQuantity: { state: 'missing' } }), 'LG-23')).toBe('pass');
  });
});
