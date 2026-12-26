import { describe, expect, it } from 'vitest';
import { clearFirst } from '../../src/photo/clear-first';

const items = (...guesses: [name: string, isGuess: boolean][]) =>
  guesses.map(([name, isGuess]) => ({ name, isGuess }));

describe('clearFirst', () => {
  it('puts a clear suggestion before a guess', () => {
    const found = items(['a', true], ['b', false]);
    expect(clearFirst(found, found)).toEqual(items(['b', false], ['a', true]));
  });

  it('asks when the best suggestion is blurred, and does not swap in another one', () => {
    const found = items(['a', false], ['b', false]);
    const checked = items(['a', true], ['b', false]);
    expect(clearFirst(found, checked)).toEqual(items(['a', true], ['b', true]));
  });

  it('keeps an empty list and a clear first suggestion', () => {
    expect(clearFirst([], [])).toEqual([]);
    const found = items(['a', false], ['b', false]);
    expect(clearFirst(found, found)).toEqual(found);
  });
});
