import { describe, expect, it } from 'vitest';
import { companyKey, summarise } from '../../src/inspections/summary';
import type { InspectionRow } from '../../src/inspections/types';

let count = 0;
const row = (day: string, changes: Partial<InspectionRow> = {}): InspectionRow => ({
  id: String(count++),
  inspectorId: 'a',
  inspectorName: 'Asha',
  // Late in the evening in India, which is the same day.
  createdAt: new Date(`${day}T18:00:00Z`),
  product: 'Soap',
  maker: 'Kaveri Pvt Ltd',
  shop: '',
  place: '',
  source: 'photo',
  outcome: 'fail',
  failed: ['LG-09'],
  status: 'open',
  ...changes,
});

describe('summarise', () => {
  it('counts results, cases and the rules that failed', () => {
    const { inspected, outcomes, cases, violations } = summarise(
      [
        row('2026-12-01', { failed: ['LG-12', 'LG-10'] }),
        row('2026-12-02', { failed: ['LG-12'], status: 'resolved' }),
        row('2026-12-03', { outcome: 'pass', failed: [], status: 'no-action' }),
      ],
      '2026-12-01',
      '2026-12-07',
    );
    expect(inspected).toBe(3);
    expect(outcomes).toEqual({ fail: 2, review: 0, pass: 1, 'not-checked': 0 });
    expect(cases).toEqual({ open: 1, 'notice-sent': 0, resolved: 1, 'no-action': 1 });
    expect(violations).toEqual([
      { ruleId: 'LG-12', count: 2 },
      { ruleId: 'LG-10', count: 1 },
    ]);
  });

  it('finds companies that failed more than once, however their name is written', () => {
    const { offenders } = summarise(
      [
        row('2026-12-01', { maker: 'Kaveri Home-Care Pvt. Ltd.' }),
        row('2026-12-01', { maker: 'KAVERI HOME CARE PRIVATE LIMITED' }),
        row('2026-12-01', { maker: 'Kaveri Home Care', outcome: 'pass' }),
        row('2026-12-01', { maker: 'Sona' }),
        row('2026-12-01', { maker: '' }),
        row('2026-12-01', { maker: '' }),
      ],
      '2026-12-01',
      '2026-12-01',
    );
    expect(offenders).toEqual([{ name: 'Kaveri Home-Care Pvt. Ltd.', inspected: 3, failed: 2 }]);
  });

  it('puts the worst first, and orders equals by name', () => {
    const makers = ['Zed', 'Zed', 'Amar', 'Amar', 'Mira', 'Mira', 'Mira'];
    const { offenders, periods } = summarise(
      // The last one is from before the time shown.
      [...makers.map((maker) => row('2026-12-02', { maker })), row('2026-11-01', { maker: 'Old' })],
      '2026-12-01',
      '2026-12-03',
    );
    expect(offenders.map(({ name }) => name)).toEqual(['Mira', 'Amar', 'Zed']);
    expect(periods.map(({ failed }) => failed)).toEqual([0, 7, 0]);
  });

  it('lists open cases with the oldest first', () => {
    const rows = [row('2026-12-05'), row('2026-12-02'), row('2026-12-01', { status: 'resolved' })];
    const { waiting } = summarise(rows, '2026-12-01', '2026-12-07');
    expect(waiting.map(({ id }) => id)).toEqual([rows[1]?.id, rows[0]?.id]);
  });

  it.each([
    ['days', '2026-12-01', '2026-12-14', 14, ['2026-12-01', '2026-12-01']],
    ['weeks', '2026-10-01', '2026-12-26', 13, ['2026-10-01', '2026-10-07']],
    ['months', '2026-01-15', '2026-12-26', 12, ['2026-01-15', '2026-01-31']],
  ])('shows %s, with no gap and no overlap', (_, first, last, length, [from, to]) => {
    const { periods } = summarise([row(first), row(last, { outcome: 'pass' })], first, last);
    expect(periods).toHaveLength(length);
    expect(periods[0]).toEqual({ from, to, inspected: 1, failed: 1 });
    expect(periods.at(-1)).toMatchObject({ to: last, inspected: 1, failed: 0 });
    for (const [i, period] of periods.entries()) {
      const next = periods[i + 1];
      if (next) expect(Date.parse(next.from) - Date.parse(period.to)).toBe(86_400_000);
    }
  });
});

it('keeps names in other scripts, and tells different companies apart', () => {
  expect(companyKey('कावेरी होम केयर')).toBe('कावेरी होम केयर');
  expect(companyKey('Tata Ltd')).not.toBe(companyKey('Tatva Ltd'));
  expect(companyKey('Pvt. Ltd.')).toBe('');
});
