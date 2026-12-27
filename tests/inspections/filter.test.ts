import { describe, expect, it } from 'vitest';
import type { RuleId } from '../../src/core/rules/types';
import { dayOf, filterFrom, matches, searchable, startOfDay } from '../../src/inspections/filter';

const read = (query: string) => filterFrom(new URLSearchParams(query));

describe('filterFrom', () => {
  it('reads everything it knows', () => {
    expect(
      read('q=Hair+OIL&result=fail&status=open&by=abc-1&rule=LG-09&from=2026-12-01&to=2026-12-31'),
    ).toEqual({
      words: ['hair', 'oil'],
      outcome: 'fail',
      status: 'open',
      inspectorId: 'abc-1',
      rule: 'LG-09',
      from: new Date('2026-11-30T18:30:00Z'),
      before: new Date('2026-12-31T18:30:00Z'),
    });
  });

  it('leaves out what makes no sense', () => {
    expect(read('result=maybe&status=x&by=$ne&from=2026-13-45&to=yesterday')).toEqual({
      words: [],
    });
    expect(read(`q=${'a+'.repeat(20)}${'b'.repeat(200)}`).words).toHaveLength(8);
    expect(read(`q=${'b'.repeat(200)}`).words[0]).toHaveLength(60);
  });
});

it('counts days as they are in India', () => {
  expect(dayOf(new Date('2026-12-01T18:29:00Z'))).toBe('2026-12-01');
  expect(dayOf(new Date('2026-12-01T18:30:00Z'))).toBe('2026-12-02');
  expect(dayOf(startOfDay('2026-12-02'))).toBe('2026-12-02');
});

it('needs every word, in any of the texts', () => {
  const item = {
    search: searchable('Hair  Oil', 'Kaveri', 'Ｓhop'),
    outcome: 'fail',
    status: 'open',
    inspectorId: null,
    createdAt: new Date(0),
    failed: ['LG-09'] as RuleId[],
  } as const;
  expect(matches(item, { words: ['hair oil', 'shop'] })).toBe(true);
  expect(matches(item, { words: ['oil kaveri'] })).toBe(false);
  expect(matches(item, { words: [], inspectorId: 'a' })).toBe(false);
  expect(matches(item, { words: [], rule: 'LG-09' })).toBe(true);
  expect(matches(item, { words: [], rule: 'LG-10' })).toBe(false);
});
