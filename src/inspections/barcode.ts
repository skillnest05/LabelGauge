import { withPlainDigits } from '../core/rules/shared';

/** The last digit follows from the others, so most slips of a finger are caught. */
function hasRightCheckDigit(digits: string): boolean {
  const sum = [...digits]
    .reverse()
    .reduce((total, digit, i) => total + Number(digit) * (i % 2 === 0 ? 1 : 3), 0);
  return sum % 10 === 0;
}

/**
 * The number under a barcode, or `undefined` if it cannot be one. A 12-digit number from America
 * gets a zero in front, which is how the same product is numbered everywhere else.
 */
export function readBarcode(typed: string): string | undefined {
  const digits = withPlainDigits(typed).replace(/[\s-]+/g, '');
  if (!/^(?:\d{8}|\d{12,13})$/.test(digits) || /^0+$/.test(digits)) return undefined;
  if (!hasRightCheckDigit(digits)) return undefined;
  return digits.length === 12 ? `0${digits}` : digits;
}

/** Thirteen digits as they stand under the bars: together, or as 1, 6 and 6. */
const PRINTED = /(?<![\d+]|\d[\s-])\d(?: ?\d{6}){2}(?!\d|[\s-]\d)/g;

/** Finds a barcode number in text that was read from a pack. */
export function findBarcode(text: string): string | undefined {
  for (const [found] of text.matchAll(PRINTED)) {
    const barcode = readBarcode(found);
    if (barcode) return barcode;
  }
  return undefined;
}
