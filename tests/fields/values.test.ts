import { describe, expect, it } from 'vitest';
import { toPlain } from '../../src/core/fields/text';
import {
  readAmount,
  readDate,
  readPhone,
  readPrice,
  readUnitPrice,
  saysInclusiveOfTaxes,
} from '../../src/core/fields/values';

const plain = (text: string) => toPlain(text).text;

describe('readAmount', () => {
  it.each([
    ['500 g', 'mass', 500_000, 'g'],
    ['1.5 kg', 'mass', 1_500_000, 'kg'],
    ['1,000 gms', 'mass', 1_000_000, 'g'],
    ['200ml', 'volume', 200_000, 'ml'],
    ['5 Litres', 'volume', 5_000_000, 'L'],
    ['90 cm', 'length', 90_000, 'cm'],
    ['100 m', 'length', 10_000_000, 'm'],
    ['10 N', 'count', 10_000, 'piece'],
    ['५०० ग्राम', 'mass', 500_000, 'g'],
    ['१ किग्रा', 'mass', 1_000_000, 'kg'],
    ['२५० मिली', 'volume', 250_000, 'ml'],
    ['४ नग', 'count', 4_000, 'piece'],
    ['4 x 125 g', 'mass', 500_000, 'g'],
    ['4 × 125 g = 500 g', 'mass', 500_000, 'g'],
    ['500 g (4 x 125 g)', 'mass', 500_000, 'g'],
    ['75 g x 3', 'mass', 225_000, 'g'],
    ['3 bars x 75 g', 'mass', 225_000, 'g'],
    ['250 ml ℮', 'volume', 250_000, 'ml'],
    ['250 mle', 'volume', 250_000, 'ml'],
    ['75 g e', 'mass', 75_000, 'g'],
  ])('reads "%s"', (text, kind, amountMilli, unitShown) => {
    expect(readAmount(plain(text))?.value).toEqual({ kind, amountMilli, unitShown });
  });

  it.each([
    ['1 dozen', 12],
    ['2 Dozens', 24],
    ['1 gross', 144],
  ])('counts the pieces in "%s"', (text, pieces) => {
    expect(readAmount(text, true)?.value).toMatchObject({
      kind: 'count',
      amountMilli: pieces * 1000,
    });
  });

  it('counts other things only when the caption is about the quantity', () => {
    expect(readAmount('30 bags')).toBeUndefined();
    expect(readAmount('30 bags', true)?.value).toMatchObject({
      kind: 'count',
      amountMilli: 30_000,
    });
    expect(readAmount(': 12', true)?.value).toMatchObject({ kind: 'count', unitShown: 'other' });
    expect(readAmount('24 months', true)).toBeUndefined();
  });

  it('does not take a number that is part of something else', () => {
    expect(readAmount('E500 g')).toBeUndefined();
    expect(readAmount('5 green chillies')).toBeUndefined();
    expect(readAmount('')).toBeUndefined();
  });
});

describe('readPrice', () => {
  it.each([
    ['₹ 125.00', 12_500],
    ['Rs. 1,299/-', 129_900],
    ['Rs.99.50', 9_950],
    ['INR 45', 4_500],
    ['` 60.00', 6_000],
    ['रु. ६०.००', 6_000],
    ['₹ 1,25,000', 12_500_000],
    [': 45.00', 4_500],
    ['250/-', 25_000],
    ['(incl. of 5 taxes) ₹ 80', 8_000],
    ['₹0.50/ml ₹50.00', 5_000],
    ['Rs. 2 499 (inclusive of all taxes)', 249_900],
    ['₹ 12 499.50', 1_249_950],
    ['Rs 2 499/-', 249_900],
    ['Rs 2 499.', 249_900],
    // The second number is something else.
    ['Rs. 50 500 g', 5_000],
    ['Rs. 50 400 001', 5_000],
    ['Rs. 99.00 250', 9_900],
  ])('reads "%s"', (text, paise) => {
    expect(readPrice(plain(text))?.value).toEqual({ paise });
  });

  it('leaves out a price per unit, a percentage and plain words', () => {
    expect(readPrice('₹0.50 per ml')).toBeUndefined();
    expect(readPrice('20% off')).toBeUndefined();
    expect(readPrice('see top of pack')).toBeUndefined();
  });
});

describe('readUnitPrice', () => {
  it.each([
    ['₹0.25 per g', 25, 'g'],
    ['Rs. 0.29/ml', 29, 'ml'],
    ['USP (₹/ml) 0.29', 29, 'ml'],
    ['₹ 2.50 per N', 250, 'piece'],
    ['₹ 120 per 1 kg', 12_000, 'kg'],
    ['Price per 100 g: Rs 50', 5_000, 'other'],
    ['₹ ०.१२ प्रति ग्राम', 12, 'g'],
    ['₹50.00 ₹0.50/ml', 50, 'ml'],
  ])('reads "%s"', (text, paise, per) => {
    expect(readUnitPrice(plain(text))?.value).toEqual({ paise, per });
  });

  it('needs a unit, a price and, without a caption, a currency', () => {
    expect(readUnitPrice('₹ 50')).toBeUndefined();
    expect(readUnitPrice('per g')).toBeUndefined();
    expect(readUnitPrice('Energy 520 per 100 g', true)).toBeUndefined();
  });
});

describe('readDate', () => {
  it.each([
    ['11/2026', 11, 2026],
    ['NOV 2026', 11, 2026],
    ['Nov-26', 11, 2026],
    ["Sept. '26", 9, 2026],
    ['21-06-2026', 6, 2026],
    ['05/03/26', 3, 2026],
    ['12 March 2026', 3, 2026],
    ['2026-06', 6, 2026],
    ['06 26', 6, 2026],
    ['अक्टूबर २०२६', 10, 2026],
    ['मार्च 2026', 3, 2026],
  ])('reads "%s"', (text, month, year) => {
    expect(readDate(plain(text))?.value).toEqual({ month, year });
  });

  it('takes the first date, and nothing from other text', () => {
    expect(readDate('04/2026 Exp 03/2028')?.value).toEqual({ month: 4, year: 2026 });
    expect(readDate('see bottom of pack')).toBeUndefined();
    expect(readDate('24 months')).toBeUndefined();
  });

  it('keeps an impossible month, so the rules can point it out', () => {
    expect(readDate('13/2026')?.value).toEqual({ month: 13, year: 2026 });
  });
});

describe('readPhone', () => {
  it.each([
    ['Ph: 1800 000 6060', '1800 000 6060'],
    ['Tel. +91 22 0000 7781, care@x.example', '+91 22 0000 7781'],
    ['022-00001234', '022-00001234'],
    ['Mumbai 400059. Call 98000 00000', '98000 00000'],
  ])('reads "%s"', (text, phone) => {
    expect(readPhone(text)?.value).toBe(phone);
  });

  it('does not take a PIN code or a long licence number', () => {
    expect(readPhone('Mumbai 400059')).toBeUndefined();
    expect(readPhone('Code 12-34-56')).toBeUndefined();
    expect(readPhone('Lic. 10012345678901')).toBeUndefined();
  });
});

describe('saysInclusiveOfTaxes', () => {
  it.each(['Inclusive of all taxes', 'Incl. of all taxes', 'incl all taxes', 'सभी करों सहित'])(
    'accepts "%s"',
    (text) => expect(saysInclusiveOfTaxes(plain(text))).toBe(true),
  );
  it('rejects taxes extra', () => expect(saysInclusiveOfTaxes('Local taxes extra')).toBe(false));
});

describe('toPlain', () => {
  it.each([
    ['मूल्य रु ५०', 'मलय rs 50'],
    ['50 – 60 × 2', '50 - 60 x 2'],
    ['importer’s', "importer's"],
    ['शुद्ध  मात्रा', plain('शुद्ध मात्रा')],
  ])('simplifies "%s"', (text, expected) => expect(plain(text)).toBe(expected));
});
