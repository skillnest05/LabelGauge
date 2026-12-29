import { describe, expect, it } from 'vitest';
import { formatDate, formatDay, formatMoment } from '../../src/components/dates';

const DAY = { day: 'numeric', month: 'long', year: 'numeric' } as const;

describe('dates', () => {
  it('writes dates as a browser would in India', () => {
    // Every 37 hours and 13 minutes for some years, so each hour, month and leap day comes up.
    for (let time = Date.UTC(2023, 11, 30); time < Date.UTC(2029, 0, 3); time += 133_980_000) {
      const moment = new Date(time);
      const day = moment.toISOString().slice(0, 10);
      const zone = { timeZone: 'Asia/Kolkata' };
      const clock = moment
        .toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', ...zone })
        .replace(/\s/g, ' ');
      const inIndia = moment.toLocaleDateString('en-IN', { ...DAY, ...zone });
      expect(formatDate(day)).toBe(
        new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { ...DAY, timeZone: 'UTC' }),
      );
      expect(formatDay(moment)).toBe(inIndia);
      expect(formatDay(moment.toISOString())).toBe(inIndia);
      expect(formatMoment(moment)).toBe(`${inIndia}, ${clock}`);
    }
  });
});
