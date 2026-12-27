import type { LabelFacts, Outcome, Rule } from './types';

/** Rule 6(3) bans stickers that change a detail, and rule 18 bans changing a printed price. */
export const stickerRules: Rule[] = [
  {
    id: 'LG-19',
    title: 'Stickers and changed prices',
    clause: 'Rule 6(3), 18(5) and 18(6)',
    effectiveFrom: '2024-01-01',
    check: (facts) => [outcomeFor(facts)],
  },
];

function outcomeFor({ source, stickers, product }: LabelFacts): Outcome {
  if (source === 'artwork') {
    return { verdict: 'not-applicable', message: 'This is checked on a finished pack.' };
  }
  switch (stickers) {
    case 'none':
      return { verdict: 'pass', message: 'No detail was changed after printing.' };
    case 'lowers-mrp':
      return {
        verdict: 'pass',
        message: 'A sticker may lower the MRP while the printed MRP can still be read.',
      };
    case 'changes-details':
      return {
        verdict: 'fail',
        message: product.imported
          ? 'A detail or the price was covered or changed. An importer may add a label, but not one that hides or changes what is printed.'
          : 'A detail or the price was covered or changed. A sticker may only lower the MRP, and the printed MRP must stay readable.',
      };
    case null:
      return {
        verdict: 'review',
        message: 'Look for stickers over the details and for a price that was changed.',
      };
  }
}
