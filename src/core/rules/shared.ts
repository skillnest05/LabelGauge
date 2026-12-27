import type { Field, FieldName, Outcome, Product, Verdict } from './types';

const SERIOUSNESS: Verdict[] = ['fail', 'review', 'pass', 'not-applicable'];

export function worst(verdicts: Verdict[]): Verdict {
  return SERIOUSNESS.find((verdict) => verdicts.includes(verdict)) ?? 'not-applicable';
}

/** The largest error seen when measuring letters on test PDFs, in thousandths of a mm. */
const TOLERANCE_MICRONS = 30;
export const TOLERANCE_MM = TOLERANCE_MICRONS / 1000;

/** Compares a measured size with a minimum. Too close to call is `review`. */
export function compareSize(
  measuredMm: number,
  minimumMm: number,
  errorMm = TOLERANCE_MM,
): 'pass' | 'review' | 'fail' {
  const difference = Math.round(measuredMm * 1000) - Math.round(minimumMm * 1000);
  const tolerance = Math.max(TOLERANCE_MICRONS, Math.round(errorMm * 1000));
  if (difference > tolerance) return 'pass';
  return difference < -tolerance ? 'fail' : 'review';
}

/** A size from a photo is an estimate, so it is not shown to a hundredth. */
export function mm(value: number, errorMm = 0): string {
  return errorMm > 0 ? `about ${value.toFixed(1)} mm` : `${Number(value.toFixed(2))} mm`;
}

export function rupees(paise: number): string {
  return `Rs ${(paise / 100).toFixed(2)}`;
}

export function isBlank(text: string): boolean {
  return text.trim() === '';
}

/** Turns Devanagari digits into 0-9. */
export function withPlainDigits(text: string): string {
  return text.replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966));
}

export function mayUseQr(product: Product): boolean {
  return product.category === 'electronic' && product.hasQrForDetails;
}

/** Adds the field name and its place on the artwork to an outcome. */
export function at(name: FieldName, field: Field<unknown>, outcome: Outcome): Outcome {
  const evidence = field.state === 'present' ? field.evidence : undefined;
  return { ...outcome, field: name, ...(evidence && { evidence }) };
}

/** Handles a required detail that is missing or unconfirmed, or hands its value to `check`. */
export function required<T>(
  name: FieldName,
  field: Field<T>,
  label: string,
  check: (value: T) => Outcome,
): Outcome {
  switch (field.state) {
    case 'present':
      return at(name, field, check(field.value));
    case 'missing':
      return { verdict: 'fail', field: name, message: `The ${label} is missing.` };
    case 'unknown':
      return { verdict: 'review', field: name, message: `Confirm whether the ${label} is shown.` };
  }
}
