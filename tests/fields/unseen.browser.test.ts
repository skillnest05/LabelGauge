import { expect, it } from 'vitest';
import { score } from './score';

// These labels were written before the finder. Its first run on them, before any fix, got 131 of 137
// exactly right, 1 more apart from letters the PDF does not name, 5 wrong and no false finds.
it('finds the details on the unseen labels', async () => {
  const { total, right, unreadable, misses, falseFinds } = await score('unseen');
  const report = [...misses, ...falseFinds].map((miss) => JSON.stringify(miss)).join('\n');
  expect(
    `${right} right, ${unreadable} with unreadable letters, of ${total}, ${falseFinds.length} false\n${report}`,
  ).toBe('136 right, 1 with unreadable letters, of 137, 0 false\n');
});
