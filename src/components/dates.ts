import type { CheckResult } from '../core/rules';

/** A date such as 2026-12-01 as "1 December 2026". */
export function formatDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** A moment as a day in India, such as "24 December 2026". */
export function formatDay(moment: string | Date): string {
  return new Date(moment).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

/** Which rules a result is based on, to end the sentence "checked against …". */
export function rulesUsed({ source, packedOn }: CheckResult): string {
  const day = formatDate(packedOn);
  return source === 'listing'
    ? `the rules for online listings on ${day}`
    : `the rules for packs made on ${day}`;
}

/** A moment as a day and time in India, such as "24 December 2026, 3:30 pm". */
export function formatMoment(moment: string | Date): string {
  const time = new Date(moment).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  });
  return `${formatDay(moment)}, ${time}`;
}
