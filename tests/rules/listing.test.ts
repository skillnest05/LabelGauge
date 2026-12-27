import { describe, expect, it } from 'vitest';
import { checkLabel, type LabelFacts, type LabelFields } from '../../src/core/rules';
import { findingsFor, goodLabel, PACKED_ON, present, quantity, verdictOf } from './helpers';

const listing = (fields: Partial<LabelFields> = {}, rest: Partial<LabelFacts> = {}) =>
  goodLabel(
    { madeOn: { state: 'missing' }, consumerCare: { state: 'missing' }, ...fields },
    {},
    { source: 'listing', panel: null, placement: null, ...rest },
  );

describe('an online listing, rule 6(10)', () => {
  it('passes without a panel, sizes, date or contact details', () => {
    const result = checkLabel(listing(), PACKED_ON);
    expect(result).toMatchObject({ status: 'checked', verdict: 'pass', source: 'listing' });
    if (result.status !== 'checked') return;
    const ids = new Set(result.findings.map(({ ruleId }) => ruleId));
    for (const id of ['LG-12', 'LG-13', 'LG-14', 'LG-15', 'LG-16', 'LG-17', 'LG-18'] as const) {
      expect(ids).not.toContain(id);
    }
    expect(result.findings.every(({ clause }) => clause.startsWith('Rule 6(10)'))).toBe(true);
  });

  it.each([
    ['LG-01', 'maker'],
    ['LG-03', 'commonName'],
    ['LG-04', 'netQuantity'],
    ['LG-09', 'mrp'],
  ] as const)('%s fails when the %s is missing', (rule, field) => {
    expect(verdictOf(listing({ [field]: { state: 'missing' } }), rule)).toBe('fail');
  });

  it('fails an import without its country', () => {
    const facts = listing({ importer: present({ name: 'A Traders', address: 'Pune 411001' }) });
    facts.product.imported = true;
    expect(verdictOf(facts, 'LG-02')).toBe('fail');
  });

  it('asks for review when a detail is shown but written as a pack may not', () => {
    const wrongUnit = present(quantity({ unitShown: 'kg', text: '0.5 kg' }));
    expect(verdictOf(listing({ netQuantity: wrongUnit }), 'LG-05')).toBe('review');
    const mrp = present({ paise: 12500, saysInclusiveOfAllTaxes: false });
    expect(verdictOf(listing({ mrp }), 'LG-09')).toBe('review');
  });

  it('does not need a unit price, but checks one that is shown', () => {
    expect(verdictOf(listing({ unitPrice: { state: 'missing' } }), 'LG-10')).toBe('not-applicable');
    expect(verdictOf(listing(), 'LG-10')).toBe('pass');
    const wrong = present({ paise: 99, per: 'g' as const });
    expect(verdictOf(listing({ unitPrice: wrong }), 'LG-10')).toBe('review');
  });

  it('says that the pack still needs the date and the contact details', () => {
    expect(findingsFor(listing(), 'LG-08')[0]?.message).toContain('The pack does');
    expect(verdictOf(listing(), 'LG-11')).toBe('not-applicable');
  });
});

it('never checks a pack without its panel', () => {
  expect(() => checkLabel(goodLabel({}, {}, { panel: null }), PACKED_ON)).toThrow(RangeError);
});
