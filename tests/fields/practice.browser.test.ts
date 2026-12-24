import { expect, it } from 'vitest';
import { score } from './score';

it('finds the details on the practice labels', async () => {
  const { total, right, unreadable, misses, falseFinds } = await score('practice');
  const report = [...misses, ...falseFinds].map((miss) => JSON.stringify(miss)).join('\n');
  expect(`${right} right, ${unreadable} with unreadable letters, of ${total}\n${report}`).toBe(
    '135 right, 3 with unreadable letters, of 138\n',
  );
});
