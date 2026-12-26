interface Suggested {
  isGuess: boolean;
}

/**
 * Puts the clear suggestions first. `found` is the same list before the photo was considered. When
 * its best suggestion turns out to be hard to read, a clear one must not take its place without a
 * question, because it may be a different detail, such as the price of another pack.
 */
export function clearFirst<T extends Suggested>(found: Suggested[], checked: T[]): T[] {
  const isOvertaken = found[0]?.isGuess === false && checked[0]?.isGuess === true;
  if (isOvertaken) return checked.map((item) => ({ ...item, isGuess: true }));
  return [...checked].sort((a, b) => Number(a.isGuess) - Number(b.isGuess));
}
