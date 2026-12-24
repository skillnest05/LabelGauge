import { expect, it } from 'vitest';
import { CORRECT_LABELS_WITH_REVIEW, LABELS, MISTAKES, NOW } from '../../src/site/accuracy';
import { scoreLabels } from './score';

it('gives the results shown on the accuracy page', async () => {
  const { totals, score, correctLabelsWithReview, byRule, notes } = await scoreLabels();
  expect(notes).toEqual([]);
  expect(totals).toEqual({
    labels: LABELS.total,
    correct: LABELS.correct,
    planted: LABELS.planted,
  });
  expect(score).toEqual(NOW);
  expect(correctLabelsWithReview).toBe(CORRECT_LABELS_WITH_REVIEW);
  const shown = MISTAKES.map(({ rule, failed, review }) => [rule, { failed, review }]);
  expect(byRule).toEqual(Object.fromEntries(shown));
}, 60_000);
