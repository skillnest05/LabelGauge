import { describe, expect, it } from 'vitest';
import { findBarcode, readBarcode } from '../../src/inspections/barcode';
import { repeatedFailures } from '../../src/inspections/summary';

describe('readBarcode', () => {
  it.each([
    ['8901234567890', '8901234567890'],
    [' 8 901234 567890 ', '8901234567890'],
    ['8901-2345-67890', '8901234567890'],
    ['८९०१२३४५६७८९०', '8901234567890'],
    // The same product with an American and an international number.
    ['036000291452', '0036000291452'],
    ['0036000291452', '0036000291452'],
    ['96385074', '96385074'],
  ])('reads "%s"', (typed, barcode) => {
    expect(readBarcode(typed)).toBe(barcode);
  });

  it.each(['', '8901234567894', '890123456789', '12345', 'ABC', '00000000', '18901234567891'])(
    'refuses "%s"',
    (typed) => {
      expect(readBarcode(typed)).toBeUndefined();
    },
  );
});

describe('findBarcode', () => {
  it('finds the number under the bars', () => {
    expect(findBarcode('For sparkling plates.\n8 901234 567890\nBatch 12')).toBe('8901234567890');
    expect(findBarcode('8901234567890')).toBe('8901234567890');
  });

  it('is not misled by other long numbers', () => {
    expect(findBarcode('Lic. No. 10012011000168')).toBeUndefined();
    expect(findBarcode('Phone +8901234567890')).toBeUndefined();
    expect(findBarcode('Call 1800 000 4567, 98765 43210')).toBeUndefined();
    expect(findBarcode('8901234567894')).toBeUndefined();
    expect(findBarcode('8901234567894 then text 8901234567890')).toBe('8901234567890');
  });
});

it('names the checks that failed on an earlier pack of the same product too', () => {
  const at = (second: number) => new Date(second * 1000);
  const item = { createdAt: at(5), failed: ['LG-09', 'LG-12', 'LG-10'] as const };
  const others = [
    { createdAt: at(1), failed: ['LG-12'] as const },
    { createdAt: at(2), failed: ['LG-12', 'LG-01'] as const },
    // Recorded later, so it was not a warning yet.
    { createdAt: at(9), failed: ['LG-09'] as const },
  ];
  expect(repeatedFailures(item, others)).toEqual(['LG-12']);
  expect(repeatedFailures(item, [])).toEqual([]);
});
