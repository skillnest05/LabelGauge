import type { CheckResult } from '../core/rules';

const MONTHS =
  'January February March April May June July August September October November December'.split(
    ' ',
  );
const INDIA_MS = 5.5 * 3_600_000;

/*
 * Written out here, because the first date that a browser writes by itself takes a slow phone a
 * tenth of a second, just when the result should appear.
 */
const dayOf = (date: Date) =>
  `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
const inIndia = (moment: string | Date) => new Date(new Date(moment).getTime() + INDIA_MS);

/** A date such as 2026-12-01 as "1 December 2026". */
export function formatDate(date: string): string {
  return dayOf(new Date(`${date}T00:00:00Z`));
}

/** A moment as a day in India, such as "24 December 2026". */
export function formatDay(moment: string | Date): string {
  return dayOf(inIndia(moment));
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
  const time = inIndia(moment);
  const hours = time.getUTCHours();
  const minutes = String(time.getUTCMinutes()).padStart(2, '0');
  return `${dayOf(time)}, ${hours % 12 || 12}:${minutes} ${hours < 12 ? 'am' : 'pm'}`;
}
