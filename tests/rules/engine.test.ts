import { describe, expect, it } from 'vitest';
import { checkLabel, RULES } from '../../src/core/rules';
import { goodLabel, PACKED_ON, present, quantity, verdictOf } from './helpers';

const status = (facts: Parameters<typeof checkLabel>[0], on = PACKED_ON) =>
  checkLabel(facts, on).status;

describe('checkLabel', () => {
  it('passes a label that meets every rule', () => {
    expect(checkLabel(goodLabel(), PACKED_ON)).toMatchObject({
      status: 'checked',
      verdict: 'pass',
    });
  });

  it('fails the label when one rule fails, even if another needs review', () => {
    const facts = goodLabel({ mrp: { state: 'missing' }, commonName: { state: 'unknown' } });
    expect(checkLabel(facts, PACKED_ON)).toMatchObject({ verdict: 'fail' });
  });

  it('asks for review when nothing fails but something is unconfirmed', () => {
    const facts = goodLabel({ commonName: { state: 'unknown' } });
    expect(checkLabel(facts, PACKED_ON)).toMatchObject({ verdict: 'review' });
  });

  it('never passes a label whose details are all unconfirmed', () => {
    const facts = goodLabel();
    for (const name of Object.keys(facts.fields) as (keyof typeof facts.fields)[]) {
      facts.fields[name] = { state: 'unknown' };
    }
    expect(checkLabel(facts, PACKED_ON)).toMatchObject({ status: 'checked', verdict: 'review' });
  });

  it('gives every finding a rule number and a message', () => {
    const result = checkLabel(goodLabel(), PACKED_ON);
    if (result.status !== 'checked') throw new Error('not checked');
    expect(new Set(result.findings.map((f) => f.ruleId)).size).toBe(16);
    for (const finding of result.findings) {
      expect(finding.clause).toMatch(/^Rule \d+/);
      expect(finding.message.length).toBeGreaterThan(10);
    }
  });

  it('gives each rule its own id', () => {
    expect(new Set(RULES.map((rule) => rule.id)).size).toBe(RULES.length);
  });

  it('does not change the facts it is given', () => {
    const facts = goodLabel();
    const before = structuredClone(facts);
    checkLabel(facts, PACKED_ON);
    expect(facts).toEqual(before);
  });
});

describe('packing date', () => {
  it('supports packs from 1 January 2024', () => {
    expect(status(goodLabel(), '2023-12-31')).toBe('unsupported');
    expect(status(goodLabel(), '2024-01-01')).toBe('checked');
  });

  it.each([
    '',
    '2026-13-01',
    '2026-02-29',
    '2026-04-31',
    '01/12/2026',
    '2026-1-1',
    '2026-00-10',
    '2026-01-00',
  ])('rejects "%s" as a date', (date) => {
    expect(() => checkLabel(goodLabel(), date)).toThrow(RangeError);
  });

  it('accepts 29 February in a leap year', () => {
    expect(status(goodLabel(), '2024-02-29')).toBe('checked');
  });
});

describe('bad numbers', () => {
  it.each([Number.NaN, Number.POSITIVE_INFINITY, -1])('rejects %s instead of guessing', (bad) => {
    expect(() =>
      checkLabel(
        goodLabel({ mrp: present({ paise: bad, saysInclusiveOfAllTaxes: true }) }),
        PACKED_ON,
      ),
    ).toThrow(RangeError);
  });

  it('rejects money that is not in whole paise', () => {
    const facts = goodLabel({ mrp: present({ paise: 10.5, saysInclusiveOfAllTaxes: true }) });
    expect(() => checkLabel(facts, PACKED_ON)).toThrow(RangeError);
  });

  it('rejects an endless measurement', () => {
    const letters = { state: 'measured', digitsMm: Number.POSITIVE_INFINITY } as const;
    const facts = goodLabel({ commonName: present({ text: 'Soap' }, letters) });
    expect(() => checkLabel(facts, PACKED_ON)).toThrow(RangeError);
  });

  it('accepts artwork positions just outside the page', () => {
    const facts = goodLabel({
      commonName: {
        state: 'present',
        value: { text: 'Soap' },
        evidence: { page: 1, box: [-3, -3, 20, 4] },
      },
    });
    expect(status(facts)).toBe('checked');
  });

  it('rejects a panel with no size', () => {
    const facts = goodLabel(
      {},
      {},
      { panel: { marking: 'printed', shape: 'box', heightMm: 0, widthMm: 90 } },
    );
    expect(() => checkLabel(facts, PACKED_ON)).toThrow(RangeError);
  });
});

describe('products outside the rules', () => {
  it('does not check unsupported products', () => {
    expect(status(goodLabel({}, { category: 'unsupported' }))).toBe('unsupported');
  });

  const pack = (amountMilli: number, special: 'none' | 'tobacco' | 'pan-masala' = 'none') =>
    goodLabel({ netQuantity: present(quantity({ amountMilli })) }, { special });

  it('exempts packs of 10 g or less, but not 10.001 g (rule 26(a))', () => {
    expect(status(pack(10_000))).toBe('exempt');
    expect(status(pack(10_001))).toBe('checked');
  });

  it('exempts 10 ml packs', () => {
    const facts = goodLabel({
      netQuantity: present(quantity({ kind: 'volume', amountMilli: 10_000, unitShown: 'ml' })),
    });
    expect(status(facts)).toBe('exempt');
  });

  it('does not exempt a pack of 10 pieces', () => {
    const facts = goodLabel({
      netQuantity: present(quantity({ kind: 'count', amountMilli: 10_000, unitShown: 'piece' })),
    });
    expect(status(facts)).toBe('checked');
  });

  it('never exempts tobacco', () => {
    expect(status(pack(5_000, 'tobacco'))).toBe('checked');
  });

  it('stops exempting pan masala from 1 February 2026', () => {
    expect(status(pack(5_000, 'pan-masala'), '2026-01-31')).toBe('exempt');
    expect(status(pack(5_000, 'pan-masala'), '2026-02-01')).toBe('checked');
  });

  it('does not treat an empty quantity as a small pack', () => {
    expect(status(pack(0))).toBe('checked');
  });
});

describe('LG-17 green or brown dot on cosmetics, rule 6(8)', () => {
  const cosmetic = (originDot: Parameters<typeof goodLabel>[0]) =>
    goodLabel(originDot, { category: 'cosmetic' });

  it('requires the dot up to 20 September 2026', () => {
    expect(verdictOf(cosmetic({}), 'LG-17', '2026-09-20')).toBe('fail');
  });

  it('is gone from 21 September 2026', () => {
    const result = checkLabel(cosmetic({}), '2026-09-21');
    if (result.status !== 'checked') throw new Error('not checked');
    expect(result.findings.some((f) => f.ruleId === 'LG-17')).toBe(false);
  });

  it.each([
    ['green', true, 'pass'],
    ['red', true, 'pass'],
    ['brown', true, 'pass'],
    ['other', true, 'fail'],
    ['green', false, 'fail'],
    ['green', null, 'review'],
  ] as const)('with a %s dot, at top: %s, gives %s', (colour, atTopOfPanel, expected) => {
    const facts = cosmetic({ originDot: present({ colour, atTopOfPanel }) });
    expect(verdictOf(facts, 'LG-17', '2026-06-01')).toBe(expected);
  });

  it('asks for review when nobody has looked for the dot', () => {
    expect(verdictOf(cosmetic({ originDot: { state: 'unknown' } }), 'LG-17', '2026-06-01')).toBe(
      'review',
    );
  });

  it('does not apply to other products', () => {
    expect(verdictOf(goodLabel(), 'LG-17', '2026-06-01')).toBe('not-applicable');
  });
});
