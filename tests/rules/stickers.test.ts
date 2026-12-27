import { describe, expect, it } from 'vitest';
import { checkLabel } from '../../src/core/rules';
import { findingsFor, goodLabel, PACKED_ON, verdictOf } from './helpers';

const pack = (stickers: Parameters<typeof goodLabel>[2] & object, imported = false) =>
  goodLabel({}, { imported }, { source: 'photo', ...stickers });

describe('LG-19 stickers and changed prices, rules 6(3) and 18', () => {
  it.each([
    ['none', 'pass'],
    ['lowers-mrp', 'pass'],
    ['changes-details', 'fail'],
    [null, 'review'],
  ] as const)('%s on a pack gives %s', (stickers, verdict) => {
    expect(verdictOf(pack({ stickers }), 'LG-19')).toBe(verdict);
  });

  it('says that an importer may add a label, but not one that hides a price', () => {
    const [finding] = findingsFor(pack({ stickers: 'changes-details' }, true), 'LG-19');
    expect(finding).toMatchObject({ verdict: 'fail', message: expect.stringMatching(/importer/i) });
  });

  it('does not ask about artwork, which nobody has put a sticker on', () => {
    for (const stickers of [null, 'changes-details'] as const) {
      const facts = goodLabel({}, {}, { source: 'artwork', stickers });
      expect(verdictOf(facts, 'LG-19')).toBe('not-applicable');
    }
  });

  it('leaves listings out', () => {
    const facts = goodLabel({}, {}, { source: 'listing', panel: null, stickers: null });
    const result = checkLabel(facts, PACKED_ON);
    expect(result.status === 'checked' && result.findings.map((f) => f.ruleId)).not.toContain(
      'LG-19',
    );
  });
});
