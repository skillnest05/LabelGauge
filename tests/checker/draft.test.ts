import { describe, expect, it } from 'vitest';
import {
  answersFrom,
  emptyPack,
  factsFrom,
  fieldsToAsk,
  newScale,
  otherWords,
  placementOf,
  placementSeen,
  productFrom,
  remeasured,
  scaleFrom,
  scaleOfCard,
  withPackingDate,
  type Details,
  type PackAnswers,
} from '../../src/checker/draft';
import type { LabelReading, MeasuredSuggestions } from '../../src/pdf/read-label';

const letters = { state: 'measured', digitsMm: 2 } as const;
const evidence = { page: 1, box: [1, 2, 3, 4] as [number, number, number, number] };
const found = <T>(value: T, isGuess = false) => [{ value, letters, evidence, parts: [], isGuess }];
const nothing: MeasuredSuggestions = {
  maker: [],
  packer: [],
  importer: [],
  countryOfOrigin: [],
  commonName: [],
  netQuantity: [],
  madeOn: [],
  mrp: [],
  unitPrice: [],
  consumerCare: [],
  dimensions: [],
  bestBefore: [],
};
const suggestions: MeasuredSuggestions = {
  ...nothing,
  maker: found({ name: 'Acme', address: '1 Mill Road, Pune 411001' }),
  commonName: found({ text: 'Soap' }, true),
  netQuantity: found({
    kind: 'mass',
    amountMilli: 1_250_000,
    unitShown: 'kg',
    text: 'Net Wt 1.25 kg',
    contrastRatio: 9,
    clearSpace: { aboveMm: 1, belowMm: 2, leftMm: null, rightMm: null },
  }),
  mrp: found({ paise: 12_550, saysInclusiveOfAllTaxes: true, contrastRatio: 7 }),
};
const pack: PackAnswers = { ...emptyPack('2026-12-01'), heightMm: '90', widthMm: '120' };

const facts = (details: Details, changes: Partial<PackAnswers> = {}) => {
  const result = factsFrom({ ...pack, ...changes }, details, 'other words');
  if (!result.facts) throw new Error(JSON.stringify(result.problems));
  return result.facts;
};
const problems = (details: Details, changes: Partial<PackAnswers> = {}) =>
  factsFrom({ ...pack, ...changes }, details, '').problems;

describe('answersFrom', () => {
  const details = answersFrom(suggestions);

  it('fills in what was found, ready to confirm', () => {
    expect(details.maker).toMatchObject({
      answer: 'present',
      values: { name: 'Acme', address: '1 Mill Road, Pune 411001' },
      mark: { letters, evidence },
    });
    expect(details.netQuantity.values).toEqual({
      amount: '1.25',
      unit: 'kg',
      text: 'Net Wt 1.25 kg',
    });
    expect(details.mrp.values).toEqual({ rupees: '125.50', inclusive: 'yes' });
  });

  it('leaves guesses and details it did not find for the user to answer', () => {
    expect(details.commonName).toMatchObject({ answer: 'unknown', values: { text: 'Soap' } });
    expect(details.unitPrice).toMatchObject({ answer: 'unknown', mark: undefined });
    expect(details.originDot.answer).toBe('unknown');
  });
});

describe('factsFrom', () => {
  it('gives the rules exactly what was found and confirmed', () => {
    const { fields, panel, otherText } = facts(answersFrom(suggestions));
    expect(fields.netQuantity).toEqual({
      state: 'present',
      letters,
      evidence,
      value: suggestions.netQuantity[0]?.value,
    });
    expect(fields.mrp).toEqual({
      state: 'present',
      letters,
      evidence,
      value: suggestions.mrp[0]?.value,
    });
    expect(fields.unitPrice).toEqual({ state: 'unknown' });
    expect(panel).toEqual({ marking: 'printed', shape: 'box', heightMm: 90, widthMm: 120 });
    expect(otherText).toBe('other words');
  });

  it('never treats an unanswered detail as present or missing', () => {
    const { fields } = facts(answersFrom(nothing));
    const states = fieldsToAsk(pack).map((field) => fields[field].state);
    expect(new Set(states)).toEqual(new Set(['unknown']));
  });

  it('does not suggest a month of making that has not come yet', () => {
    const from = (year: number, isGuess: boolean) =>
      answersFrom({ ...suggestions, madeOn: found({ month: 1, year }, isGuess) }, '2026-12-27')
        .madeOn.values;
    expect(from(2029, true)).toEqual({ month: '', year: '' });
    expect(from(2026, true)).toEqual({ month: '1', year: '2026' });
    // A caption says that this is the date of making. The check then finds the mistake.
    expect(from(2029, false)).toEqual({ month: '1', year: '2029' });
  });

  it('uses the corrected value, and keeps the measured letters', () => {
    const details = answersFrom(suggestions);
    details.mrp = { ...details.mrp, values: { rupees: '1,299', inclusive: 'no' } };
    expect(facts(details).fields.mrp).toMatchObject({
      letters,
      value: { paise: 129_900, saysInclusiveOfAllTaxes: false, contrastRatio: 7 },
    });
  });

  it('converts each unit without rounding errors', () => {
    const amount = (text: string, unit: string) => {
      const details = answersFrom(suggestions);
      details.netQuantity = { ...details.netQuantity, values: { amount: text, unit, text: '' } };
      const field = facts(details).fields.netQuantity;
      return field.state === 'present' ? [field.value.kind, field.value.amountMilli] : [];
    };
    expect(amount('0.07', 'kg')).toEqual(['mass', 70_000]);
    expect(amount('1.1', 'L')).toEqual(['volume', 1_100_000]);
    expect(amount('2.5', 'm')).toEqual(['length', 250_000]);
    expect(amount('12', 'piece')).toEqual(['count', 12_000]);
    expect(amount('1', 'other')).toEqual(['count', 1_000]);
  });

  it('accepts a detail that was typed in but not pointed to', () => {
    const details = answersFrom(nothing);
    details.commonName = { ...details.commonName, answer: 'present', values: { text: 'Soap' } };
    expect(facts(details).fields.commonName).toEqual({ state: 'present', value: { text: 'Soap' } });
  });

  it('names each number that cannot be used', () => {
    const details = answersFrom(suggestions);
    details.mrp = { ...details.mrp, values: { rupees: 'fifty', inclusive: 'yes' } };
    details.netQuantity = { ...details.netQuantity, values: { amount: '', unit: 'g', text: '' } };
    details.madeOn = { ...details.madeOn, answer: 'present', values: { month: '', year: '26' } };
    expect(Object.keys(problems(details))).toEqual(['netQuantity', 'madeOn', 'mrp']);
  });

  it('does not complain about a bad number in a detail marked as missing', () => {
    const details = answersFrom(suggestions);
    details.mrp = {
      ...details.mrp,
      answer: 'missing',
      values: { rupees: 'fifty', inclusive: 'yes' },
    };
    expect(facts(details).fields.mrp).toEqual({ state: 'missing' });
  });

  it('needs a real size and date', () => {
    const details = answersFrom(suggestions);
    expect(problems(details, { heightMm: '0' })).toHaveProperty('heightMm');
    expect(problems(details, { widthMm: '' })).toHaveProperty('widthMm');
    expect(problems(details, { packedOn: '' })).toHaveProperty('packedOn');
    expect(problems(details, { shape: 'cylinder', circumferenceMm: '-3' })).toHaveProperty(
      'circumferenceMm',
    );
    expect(problems(details, { shape: 'other', surfaceCm2: 'x' })).toHaveProperty('surfaceCm2');
  });

  it('reads the size for each shape', () => {
    const details = answersFrom(suggestions);
    expect(facts(details, { shape: 'cylinder', circumferenceMm: '200' }).panel).toEqual({
      marking: 'printed',
      shape: 'cylinder',
      heightMm: 90,
      circumferenceMm: 200,
    });
    expect(facts(details, { shape: 'other', surfaceCm2: '250.5' }).panel).toEqual({
      marking: 'printed',
      shape: 'other',
      totalSurfaceMm2: 25_050,
    });
  });
});

describe('fieldsToAsk', () => {
  it('fills in the date, unit price and every part of a contact', () => {
    const details = answersFrom({
      ...suggestions,
      madeOn: found({ month: 11, year: 2026 }),
      unitPrice: found({ paise: 1004, per: 'kg' }),
      consumerCare: found({
        name: 'Care',
        address: '1 Mill Road, Pune 411001',
        phone: '1800 123 4567',
        email: 'care@example.com',
      }),
    });
    const { fields } = facts(details);
    expect(fields.madeOn).toMatchObject({ value: { month: 11, year: 2026 } });
    expect(fields.unitPrice).toMatchObject({ value: { paise: 1004, per: 'kg' } });
    expect(fields.consumerCare).toMatchObject({
      value: { phone: '1800 123 4567', email: 'care@example.com' },
    });
  });

  it('keeps an MRP that does not mention taxes as it is', () => {
    const mrp = found({ paise: 9900, saysInclusiveOfAllTaxes: false });
    const { fields } = facts(answersFrom({ ...suggestions, mrp }));
    expect(fields.mrp).toMatchObject({ value: { saysInclusiveOfAllTaxes: false } });
  });

  it.each([
    ['yes', true],
    ['no', false],
    ['unsure', null],
  ])('reads where the coloured dot is: %s', (atTop, atTopOfPanel) => {
    const details = answersFrom(suggestions);
    details.originDot = { answer: 'present', values: { colour: 'red', atTop }, mark: undefined };
    const { fields } = facts(details, { category: 'cosmetic', packedOn: '2026-01-01' });
    expect(fields.originDot).toMatchObject({ value: { colour: 'red', atTopOfPanel } });
  });

  it('asks only what applies to the pack', () => {
    expect(fieldsToAsk(pack)).not.toContain('importer');
    expect(fieldsToAsk({ ...pack, imported: true })).toEqual(
      expect.arrayContaining(['importer', 'countryOfOrigin']),
    );
    expect(fieldsToAsk({ ...pack, packedByAnotherCompany: true })).toContain('packer');
  });

  it('asks about the coloured dot only while the rule applied', () => {
    const cosmetic = { ...pack, category: 'cosmetic' as const };
    expect(fieldsToAsk({ ...cosmetic, packedOn: '2026-09-20' })).toContain('originDot');
    expect(fieldsToAsk({ ...cosmetic, packedOn: '2026-09-21' })).not.toContain('originDot');
  });

  it('asks for the size and the best before date only when the product needs them', () => {
    expect(fieldsToAsk(pack)).not.toContain('dimensions');
    expect(fieldsToAsk({ ...pack, sizeMatters: true })).toContain('dimensions');
    expect(fieldsToAsk({ ...pack, goesOff: true })).toContain('bestBefore');
    expect(fieldsToAsk({ ...pack, goesOff: true, category: 'food' })).not.toContain('bestBefore');
    expect(fieldsToAsk({ ...pack, source: 'listing', sizeMatters: true })).toContain('dimensions');
  });

  it('takes the typed size and date, and what was said about the product', () => {
    const details = answersFrom(suggestions);
    expect(details.dimensions).toMatchObject({ answer: 'unknown', values: { text: '' } });
    details.dimensions = { answer: 'present', values: { text: ' 90 x 150 cm ' }, mark: undefined };
    const { product, fields } = facts(details, { sizeMatters: true, goesOff: true });
    expect(product).toMatchObject({ sizeMatters: true, goesOff: true });
    expect(fields.dimensions).toEqual({ state: 'present', value: { text: '90 x 150 cm' } });
    expect(fields.bestBefore).toEqual({ state: 'unknown' });
    expect(facts(details, { goesOff: true, category: 'food' }).product.goesOff).toBeNull();
  });

  it('counts stickers only on a finished pack', () => {
    const details = answersFrom(suggestions);
    const stickers = 'changes-details';
    expect(facts(details, { source: 'photo', stickers }).stickers).toBe(stickers);
    expect(facts(details, { source: 'artwork', stickers }).stickers).toBeNull();
  });

  it('marks details that were not asked as missing, so rules for them can say why', () => {
    expect(facts(answersFrom(suggestions)).fields.importer).toEqual({ state: 'missing' });
  });
});

describe('withPackingDate', () => {
  const photo: PackAnswers = { ...pack, source: 'photo' };
  const dated = (month: string, year: string, answer: 'present' | 'unknown' = 'present') => {
    const details = answersFrom(nothing);
    details.madeOn = { answer, values: { month, year }, mark: undefined };
    return details;
  };

  it('takes the month printed on a pack in the hand', () => {
    expect(withPackingDate(photo, dated('9', '2026')).packedOn).toBe('2026-09-01');
    expect(withPackingDate(photo, dated(' 09 ', '2026 ')).packedOn).toBe('2026-09-01');
  });

  it('stays at today without a clear month, or with one that has not come yet', () => {
    for (const details of [
      dated('9', '2026', 'unknown'),
      dated('13', '2026'),
      dated('9', '26'),
      dated('2', '2027'),
    ]) {
      expect(withPackingDate(photo, details).packedOn).toBe('2026-12-01');
    }
    expect(withPackingDate(pack, dated('9', '2026')).packedOn).toBe('2026-12-01');
  });
});

describe('what the words say about the product', () => {
  const reading = (found: MeasuredSuggestions, ...lines: string[]) => ({
    pages: [],
    lines: lines.map((text) => ({ page: 1, line: { text } })) as unknown as LabelReading['lines'],
    otherText: 'Keep dry',
    suggestions: found,
  });
  const partsIn = (line: number, end: number) => [{ line, start: 0, end }];

  it('fills in the kind, and whether it is imported', () => {
    expect(productFrom(answersFrom(suggestions), reading(suggestions))).toMatchObject({
      kind: 'soap',
      category: 'cosmetic',
      mayUseWhenPacked: true,
      imported: false,
    });
    const from = (text: string) => ({ ...nothing, countryOfOrigin: found({ text }) });
    expect(productFrom(answersFrom(from('China')), reading(nothing)).imported).toBe(true);
    expect(productFrom(answersFrom(from('India')), reading(nothing)).imported).toBe(false);
    const packer = found({ name: 'B', address: '' });
    expect(productFrom(answersFrom({ ...nothing, packer }), reading(nothing))).toEqual({
      imported: false,
      packedByAnotherCompany: true,
    });
  });

  it('keeps the words of a detail that was found but does not belong on this pack', () => {
    const [origin] = found({ text: 'China' });
    const [name] = found({ text: 'Clock' });
    const all = {
      ...nothing,
      countryOfOrigin: [{ ...origin, parts: partsIn(0, 13) }],
      commonName: [{ ...name, parts: partsIn(1, 5) }],
    } as MeasuredSuggestions;
    const read = reading(all, 'Made in China 88', 'Clock');
    expect(otherWords(read, pack)).toBe('Keep dry\nMade in China');
    expect(otherWords(read, { ...pack, imported: true })).toBe('Keep dry');
  });
});

it('lets a photo go without the size of its panel, but not artwork', () => {
  const details = answersFrom(suggestions);
  const none = { heightMm: '', widthMm: ' ' };
  expect(facts(details, { ...none, source: 'photo' }).panel).toBeNull();
  expect(problems(details, none)).toHaveProperty('heightMm');
  expect(problems(details, { ...none, source: 'photo', widthMm: '9' })).toHaveProperty('heightMm');
});

describe('an online listing', () => {
  const details = answersFrom(suggestions);

  it('asks only for what a shopping site must show', () => {
    expect(fieldsToAsk({ ...pack, source: 'listing' })).toEqual([
      'commonName',
      'netQuantity',
      'mrp',
      'unitPrice',
      'maker',
    ]);
  });

  it('needs no panel, and a code on the pack does not count', () => {
    const answers = { source: 'listing', heightMm: '', hasQrForDetails: true } as const;
    expect(facts(details, { ...answers, placement: 'spread' })).toMatchObject({
      source: 'listing',
      panel: null,
      placement: null,
      product: { hasQrForDetails: false },
    });
  });
});

describe('placementOf', () => {
  const pages = [{ widthMm: 100, heightMm: 100 }];
  const reading = (found: MeasuredSuggestions) => ({
    pages,
    lines: [],
    otherText: '',
    suggestions: found,
  });

  it('looks only at details that were clearly found', () => {
    const unitPrice = found({ paise: 25, per: 'g' as const });
    expect(placementOf(reading({ ...suggestions, unitPrice }))).toBe('together');
    expect(placementOf(reading({ ...suggestions, unitPrice: [] }))).toBe('together');
    expect(placementOf(reading({ ...suggestions, mrp: [] }))).toBeNull();
  });
});

describe('placementSeen', () => {
  const pages = [{ widthMm: 100, heightMm: 100 }];
  const at = <T>(value: T, x: number, y: number) => [
    { value, letters, parts: [], isGuess: true, evidence: { page: 1, box: [x, y, 20, 3] } },
  ];
  const seenIn = (found: object) =>
    placementSeen({
      pages,
      lines: [],
      otherText: '',
      suggestions: { ...nothing, ...found } as MeasuredSuggestions,
    });
  const block = { maker: at({}, 5, 5), netQuantity: at({}, 5, 12), consumerCare: at({}, 5, 20) };

  it('says which details are close together, also when they are guesses', () => {
    expect(seenIn(block)).toEqual({
      placement: 'together',
      places: [['maker', 'netQuantity', 'consumerCare']],
    });
  });

  it('lists the places when details are apart, largest first', () => {
    const found = seenIn({ ...block, mrp: at({}, 75, 80), importer: at({}, 75, 50) });
    expect(found?.placement).toBeNull();
    expect(found?.places.map((place) => place.length)).toEqual([3, 1, 1]);
  });

  it('leaves out details that only some products need, and says nothing about two', () => {
    expect(seenIn({ ...block, dimensions: at({}, 75, 80) })?.placement).toBe('together');
    expect(seenIn({ maker: block.maker, bestBefore: at({}, 5, 9) })).toBeUndefined();
  });
});

describe('a real size marked on a photo', () => {
  const photo = { widthMm: 300, heightMm: 225 };

  it('starts from the size of the main panel', () => {
    const flat = newScale('flat', photo, pack);
    expect(flat).toMatchObject({ widthMm: '120', heightMm: '90', lengthMm: '' });
    expect(scaleFrom(flat)).toEqual({
      kind: 'flat',
      corners: [
        [45, 33.75],
        [255, 33.75],
        [255, 191.25],
        [45, 191.25],
      ],
      widthMm: 120,
      heightMm: 90,
    });
    const line = newScale('line', photo, { ...pack, shape: 'cylinder' });
    expect(scaleFrom(line)).toEqual({
      kind: 'line',
      from: [150, 33.75],
      to: [150, 191.25],
      lengthMm: 90,
    });
  });

  it('can come from the printed card, and only from that', () => {
    const card = scaleFrom(newScale('flat', photo, pack));
    expect(scaleOfCard(card)).toMatchObject({ isCard: true, widthMm: '120', heightMm: '90' });
    expect(scaleOfCard(undefined)).toBeUndefined();
  });

  it('is not used while something is missing or crossed', () => {
    const flat = newScale('flat', photo, pack);
    expect(scaleFrom({ ...flat, widthMm: '' })).toBeUndefined();
    expect(scaleFrom({ ...flat, points: [...flat.points].reverse() })).toBeUndefined();
    expect(scaleFrom(newScale('line', photo, pack))).toBeUndefined();
  });

  it('brings new measurements to the answers, and keeps what was typed', () => {
    const details = answersFrom(suggestions);
    details.maker.values.name = 'Acme Ltd';
    const again = { ...suggestions, maker: suggestions.maker.map((item) => ({ ...item })) };
    for (const item of again.maker) item.letters = { state: 'measured', digitsMm: 4, errorMm: 0.4 };
    const after = remeasured(details, again);
    expect(after.maker.values.name).toBe('Acme Ltd');
    expect(after.maker.mark?.letters).toMatchObject({ digitsMm: 4 });
    expect(after.originDot).toBe(details.originDot);
    expect(remeasured(details, nothing).maker).toBe(details.maker);
  });
});
