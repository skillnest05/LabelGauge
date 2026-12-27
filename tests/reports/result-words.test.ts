import { expect, it } from 'vitest';
import { checkLabel, type CheckResult, type Finding, type Verdict } from '../../src/core/rules';
import { checkDocument } from '../../src/reports/check-report';
import { failedChecks, headline, titleOf } from '../../src/reports/result-words';
import { goodLabel, PACKED_ON } from '../rules/helpers';

const finding = (verdict: Verdict, more: Partial<Finding> = {}): Finding => ({
  ruleId: 'LG-09',
  clause: 'Rule 6(1)(e)',
  verdict,
  message: 'A message',
  ...more,
});
const checked = (verdict: 'pass' | 'fail' | 'review', findings: Finding[], source?: 'listing') =>
  ({
    status: 'checked',
    rulesVersion: '2026-09-21',
    packedOn: PACKED_ON,
    verdict,
    findings,
    ...(source && { source }),
  }) as CheckResult;

it('says the result in one line', () => {
  const [fail, review] = [finding('fail'), finding('review')];
  expect(headline(checked('fail', [fail, review]))).toBe('1 problem to fix before you print');
  expect(headline(checked('fail', [fail, fail], 'listing'))).toBe('2 problems on this listing');
  expect(headline(checked('review', [review]))).toContain('1 thing needs your review');
  expect(headline(checked('review', [review, review]))).toContain('2 things need your review');
  expect(headline(checked('pass', []))).toBe('Every check passed');
  const common = { rulesVersion: '2026-09-21', packedOn: PACKED_ON, reason: 'Small' };
  expect(headline({ ...common, status: 'exempt', clause: 'Rule 26' })).toContain('exempt');
  expect(headline({ ...common, status: 'unsupported' })).toContain('does not cover');
});

it('names the detail only for rules that look at several', () => {
  expect(titleOf(finding('fail', { field: 'mrp' }))).toBe('MRP');
  expect(titleOf(finding('fail', { ruleId: 'LG-12', field: 'mrp' }))).toBe('Letter height: MRP');
  expect(titleOf(finding('fail', { ruleId: 'LG-15', field: 'netQuantity' }))).toBe(
    'Contrast: net quantity',
  );
  expect(titleOf(finding('review', { ruleId: 'LG-12' }))).toBe('Letter height');
  expect(titleOf(finding('fail', { ruleId: 'LG-99' as Finding['ruleId'] }))).toBe('LG-99');
});

it('keeps failed checks in their order', () => {
  const findings = [finding('pass'), finding('fail', { message: 'a' }), finding('fail')];
  expect(failedChecks(findings).map(({ message }) => message)).toEqual(['a', 'A message']);
});

it('makes a file for every kind of result', () => {
  const facts = goodLabel();
  const sized = finding('fail', { actual: '1 mm', expected: '2 mm' });
  for (const result of [
    checked('fail', [sized, finding('review', { actual: '1 mm' }), finding('pass')]),
    checkLabel({ ...facts, source: 'listing', placement: null }, PACKED_ON),
  ]) {
    const file = checkDocument('Soap', result, { ...facts, source: result.source ?? 'artwork' });
    expect(file.length).toBeGreaterThan(1000);
  }
});
