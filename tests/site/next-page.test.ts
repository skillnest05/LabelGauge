import { expect, it } from 'vitest';
import { nextPage } from '../../src/site/next-page';

it.each(['/saved', '/inspections/68af00', '/join/ab_C-1', '/team'])('goes on to %s', (path) => {
  expect(nextPage(path)).toBe(path);
});

it.each([
  'https://bad.example',
  '//bad.example',
  '/\\bad.example',
  '/inspections/../r/x',
  '/join/a?next=//bad.example',
  '/team\n//bad.example',
  '/other',
  '',
  undefined,
  ['/team'],
])('never follows %j', (path) => {
  expect(nextPage(path)).toBe('/saved');
});
