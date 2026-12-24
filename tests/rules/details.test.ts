import { describe, expect, it } from 'vitest';
import type { LabelFields } from '../../src/core/rules';
import { findingsFor, goodLabel, present, quantity, verdictOf } from './helpers';

const missing = { state: 'missing' } as const;
const unknown = { state: 'unknown' } as const;
const importer = {
  name: 'Asha Imports LLP',
  address: '7 Marine Lines, Mumbai, Maharashtra 400020',
};

describe('LG-01 name and address', () => {
  const maker = (address: string, name = 'Kaveri Home Care') =>
    goodLabel({ maker: present({ name, address }) });

  it('passes a full address with a PIN code', () => {
    expect(verdictOf(goodLabel(), 'LG-01')).toBe('pass');
  });

  it('accepts a PIN written as 560 025 or in Devanagari digits', () => {
    expect(verdictOf(maker('14 Residency Road, Bengaluru, Karnataka 560 025'), 'LG-01')).toBe(
      'pass',
    );
    expect(verdictOf(maker('१४ रेजीडेंसी रोड, बेंगलुरु, कर्नाटक ५६००२५'), 'LG-01')).toBe('pass');
  });

  it('fails without a PIN code, and does not mistake a phone number for one', () => {
    expect(verdictOf(maker('14 Residency Road, Bengaluru, Karnataka'), 'LG-01')).toBe('fail');
    expect(verdictOf(maker('14 Residency Road, Bengaluru, Ph 9845012345'), 'LG-01')).toBe('fail');
  });

  it('does not mistake part of a spaced phone number for a PIN code', () => {
    expect(verdictOf(maker('14 Residency Road, Bengaluru, +91 987 654 3210'), 'LG-01')).toBe(
      'fail',
    );
    expect(verdictOf(maker('14 Residency Road, Bengaluru, 080 123 456'), 'LG-01')).toBe('fail');
  });

  it('fails when the name is blank or the maker is missing', () => {
    expect(verdictOf(maker('14 Residency Road, Bengaluru 560025', '  '), 'LG-01')).toBe('fail');
    expect(verdictOf(goodLabel({ maker: missing }), 'LG-01')).toBe('fail');
  });

  it('asks for review when the address is little more than a PIN code', () => {
    expect(verdictOf(maker('Bengaluru 560025'), 'LG-01')).toBe('review');
    expect(verdictOf(maker('Residency Road 560025'), 'LG-01')).toBe('review');
  });

  it('asks for review when the maker is unconfirmed', () => {
    expect(verdictOf(goodLabel({ maker: unknown }), 'LG-01')).toBe('review');
  });

  it('also needs the packer when another company packs the product', () => {
    const product = { packedByAnotherCompany: true };
    expect(verdictOf(goodLabel({}, product), 'LG-01')).toBe('fail');
    expect(verdictOf(goodLabel({ packer: present(importer) }, product), 'LG-01')).toBe('pass');
  });

  it('needs the importer, not the maker, on imports', () => {
    const fields = { maker: missing, countryOfOrigin: present({ text: 'Vietnam' }) };
    expect(verdictOf(goodLabel(fields, { imported: true }), 'LG-01')).toBe('fail');
    expect(
      verdictOf(goodLabel({ ...fields, importer: present(importer) }, { imported: true }), 'LG-01'),
    ).toBe('pass');
  });

  it('lets electronic products put the address behind a QR code, but not the name', () => {
    const product = { category: 'electronic', hasQrForDetails: true } as const;
    const label = (name: string) => goodLabel({ maker: present({ name, address: '' }) }, product);
    expect(verdictOf(label('Volt Labs'), 'LG-01')).toBe('pass');
    expect(verdictOf(label(''), 'LG-01')).toBe('fail');
  });

  it('ignores the QR code on products that are not electronic', () => {
    const facts = goodLabel(
      { maker: present({ name: 'Kaveri', address: '' }) },
      { hasQrForDetails: true },
    );
    expect(verdictOf(facts, 'LG-01')).toBe('fail');
  });

  it('sends food packs to review, because food law sets this rule', () => {
    expect(verdictOf(goodLabel({}, { category: 'food' }), 'LG-01')).toBe('review');
  });
});

describe('LG-02 country of origin', () => {
  const check = (countryOfOrigin: LabelFields['countryOfOrigin'], imported = true) =>
    verdictOf(goodLabel({ countryOfOrigin }, { imported }), 'LG-02');

  it('is needed only on imports', () => {
    expect(check(missing, false)).toBe('not-applicable');
    expect(check(missing)).toBe('fail');
    expect(check(present({ text: ' ' }))).toBe('fail');
    expect(check(unknown)).toBe('review');
    expect(check(present({ text: 'Vietnam' }))).toBe('pass');
  });
});

describe('LG-03 common name', () => {
  it.each([
    [present({ text: 'Dishwash powder' }), 'pass'],
    [present({ text: '' }), 'fail'],
    [missing, 'fail'],
    [unknown, 'review'],
  ] as const)('case %#', (commonName, expected) => {
    expect(verdictOf(goodLabel({ commonName }), 'LG-03')).toBe(expected);
  });

  it('may sit behind the QR code on electronic products', () => {
    const facts = goodLabel(
      { commonName: missing },
      { category: 'electronic', hasQrForDetails: true },
    );
    expect(verdictOf(facts, 'LG-03')).toBe('pass');
  });
});

describe('LG-04 net quantity', () => {
  it.each([
    [present(quantity()), 'pass'],
    [present(quantity({ amountMilli: 0 })), 'fail'],
    [missing, 'fail'],
    [unknown, 'review'],
  ] as const)('case %#', (netQuantity, expected) => {
    expect(verdictOf(goodLabel({ netQuantity }), 'LG-04')).toBe(expected);
  });
});

describe('LG-05 unit of quantity', () => {
  it.each([
    ['mass', 999_999, 'g', 'pass'],
    ['mass', 999_999, 'kg', 'fail'],
    ['mass', 1_000_000, 'g', 'pass'],
    ['mass', 1_000_000, 'kg', 'pass'],
    ['mass', 1_000_001, 'g', 'fail'],
    ['mass', 1_500_000, 'kg', 'pass'],
    ['volume', 750_000, 'ml', 'pass'],
    ['volume', 750_000, 'L', 'fail'],
    ['volume', 2_000_000, 'L', 'pass'],
    ['volume', 2_000_000, 'ml', 'fail'],
    ['length', 99_000, 'cm', 'pass'],
    ['length', 100_000, 'm', 'pass'],
    ['length', 100_000, 'cm', 'pass'],
    ['length', 100_001, 'cm', 'fail'],
    ['count', 12_000, 'piece', 'pass'],
    ['count', 12_000, 'other', 'fail'],
    ['mass', 500_000, 'ml', 'fail'],
    ['mass', 500_000, 'other', 'fail'],
  ] as const)('%s of %d shown in %s: %s', (kind, amountMilli, unitShown, expected) => {
    const facts = goodLabel({ netQuantity: present(quantity({ kind, amountMilli, unitShown })) });
    expect(verdictOf(facts, 'LG-05')).toBe(expected);
  });
});

describe('LG-06 dozen, score and gross', () => {
  const withQuantity = (text: string) =>
    verdictOf(goodLabel({ netQuantity: present(quantity({ text })) }), 'LG-06');
  const withOther = (otherText: string) => verdictOf(goodLabel({}, {}, { otherText }), 'LG-06');

  it('fails a quantity given in dozens', () => {
    expect(withQuantity('1 Dozen')).toBe('fail');
    expect(withQuantity('Half-dozen pieces')).toBe('fail');
    expect(withQuantity('1 दर्जन')).toBe('fail');
  });

  it('asks for review when the word is elsewhere, or could mean something else', () => {
    expect(withOther('Dozens of uses')).toBe('review');
    expect(withQuantity('1 gross')).toBe('review');
    expect(withOther('Score 10 out of 10')).toBe('review');
  });

  it('ignores gross weight and words that only contain the letters', () => {
    expect(withOther('Gross weight 520 g')).toBe('pass');
    expect(withOther('Gross wt. 520 g')).toBe('pass');
    expect(withOther('Underscored. Engrossing.')).toBe('pass');
  });

  it('does not join the quantity to the text that follows it', () => {
    const netQuantity = present(quantity({ text: '1 gross' }));
    const facts = goodLabel({ netQuantity }, {}, { otherText: 'Weight tested by hand' });
    expect(verdictOf(facts, 'LG-06')).toBe('review');
  });

  it('still checks other text when the quantity is missing', () => {
    expect(
      verdictOf(goodLabel({ netQuantity: missing }, {}, { otherText: 'One dozen' }), 'LG-06'),
    ).toBe('review');
  });
});

describe('LG-07 wording around the quantity', () => {
  const check = (text: string, mayUseWhenPacked = false) =>
    verdictOf(
      goodLabel({ netQuantity: present(quantity({ text })) }, { mayUseWhenPacked }),
      'LG-07',
    );

  it('allows "when packed" only for listed goods', () => {
    expect(check('Net Wt 500 g when packed')).toBe('fail');
    expect(check('Net Wt 500 g WHEN  PACKED')).toBe('fail');
    expect(check('Net Wt 500 g when packed', true)).toBe('pass');
  });

  it.each([
    'Approx. 500 g',
    'approximately 500 g',
    'Minimum 500 g',
    'Not less than 500 g',
    'Average 500 g',
    'About 500 g',
    'Jumbo 500 g',
    '500 g ± 5 g',
    'लगभग 500 g',
  ])('asks for review of "%s"', (text) => {
    expect(check(text)).toBe('review');
  });

  it('asks for review when gross weight is given as the net quantity', () => {
    expect(check('Gross weight 500 g')).toBe('review');
  });

  it('asks for review of other doubtful words even where "when packed" is allowed', () => {
    expect(check('About 500 g when packed', true)).toBe('review');
  });

  it('passes plain wording', () => {
    expect(check('Net Quantity: 500 g')).toBe('pass');
  });
});

describe('LG-08 month and year of manufacture', () => {
  const made = (month: number, year: number) =>
    verdictOf(goodLabel({ madeOn: present({ month, year }) }), 'LG-08');

  it('passes a date up to the packing month', () => {
    expect(made(12, 2026)).toBe('pass');
    expect(made(1, 2026)).toBe('pass');
  });

  it('asks for review one month ahead, which left-over packaging may show', () => {
    expect(made(1, 2027)).toBe('review');
  });

  it('fails later dates and impossible ones', () => {
    expect(made(2, 2027)).toBe('fail');
    expect(made(13, 2026)).toBe('fail');
    expect(made(0, 2026)).toBe('fail');
    expect(made(5, 26)).toBe('fail');
  });

  it('fails when missing and asks for review when unconfirmed', () => {
    expect(verdictOf(goodLabel({ madeOn: missing }), 'LG-08')).toBe('fail');
    expect(verdictOf(goodLabel({ madeOn: unknown }), 'LG-08')).toBe('review');
  });

  it('follows other laws for food and cosmetics, and does not apply to incense', () => {
    const product = (p: Parameters<typeof goodLabel>[1]) =>
      verdictOf(goodLabel({ madeOn: missing }, p), 'LG-08');
    expect(product({ category: 'food' })).toBe('review');
    expect(product({ category: 'cosmetic' })).toBe('review');
    expect(product({ special: 'incense-sticks' })).toBe('not-applicable');
  });
});

describe('LG-09 MRP', () => {
  it.each([
    [present({ paise: 12500, saysInclusiveOfAllTaxes: true }), 'pass'],
    [present({ paise: 12500, saysInclusiveOfAllTaxes: false }), 'fail'],
    [present({ paise: 0, saysInclusiveOfAllTaxes: true }), 'fail'],
    [missing, 'fail'],
    [unknown, 'review'],
  ] as const)('case %#', (mrp, expected) => {
    expect(verdictOf(goodLabel({ mrp }), 'LG-09')).toBe(expected);
  });
});

describe('LG-11 consumer care', () => {
  const care = {
    name: 'Customer Care',
    address: 'Same as above',
    phone: '1800 123 4567',
    email: 'care@example.com',
  };
  const check = (changes: Partial<typeof care>, product = {}) =>
    verdictOf(goodLabel({ consumerCare: present({ ...care, ...changes }) }, product), 'LG-11');

  it('needs a name, address, phone and email', () => {
    expect(check({})).toBe('pass');
    expect(check({ name: '' })).toBe('fail');
    expect(check({ address: ' ' })).toBe('fail');
    expect(check({ phone: '' })).toBe('fail');
    expect(check({ email: 'care at example' })).toBe('fail');
  });

  it('names every missing part in the message', () => {
    const facts = goodLabel({ consumerCare: present({ ...care, phone: '', email: '' }) });
    expect(findingsFor(facts, 'LG-11')[0]?.message).toMatch(/phone.*email/);
  });

  it('asks for review of a number too short to be a normal phone number', () => {
    expect(check({ phone: '1915' })).toBe('review');
  });

  it('needs only phone and email on electronic products with a QR code', () => {
    const electronic = { category: 'electronic', hasQrForDetails: true };
    expect(check({ name: '', address: '' }, electronic)).toBe('pass');
    expect(check({ phone: '' }, electronic)).toBe('fail');
  });

  it('fails when missing and asks for review when unconfirmed', () => {
    expect(verdictOf(goodLabel({ consumerCare: missing }), 'LG-11')).toBe('fail');
    expect(verdictOf(goodLabel({ consumerCare: unknown }), 'LG-11')).toBe('review');
  });
});

describe('LG-16 language', () => {
  it.each([
    [true, 'pass'],
    [false, 'fail'],
    [null, 'review'],
  ] as const)('%s gives %s', (inEnglishOrHindi, expected) => {
    expect(verdictOf(goodLabel({}, {}, { inEnglishOrHindi }), 'LG-16')).toBe(expected);
  });
});
