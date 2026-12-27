import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { layOutPanel, planPanel, type PanelFont } from '../../src/core/fix';
import { checkLabel, type LabelFacts } from '../../src/core/rules';
import { goodLabel, PACKED_ON, quantity } from '../rules/helpers';

/** Every letter is half as wide as the type size. */
const font: PanelFont = {
  widthEm: (text) => text.length * 0.5,
  lowercaseEm: 0.506,
  digitEm: 0.717,
};
const present = <T>(value: T) => ({ state: 'present' as const, value });
const plan = (facts: LabelFacts) => planPanel(facts, PACKED_ON);
const texts = (facts: LabelFacts) => {
  const { entries, needs } = plan(facts);
  expect(needs).toEqual([]);
  return entries.map(({ text }) => text);
};

describe('planPanel', () => {
  it('writes every detail the way the rules ask for', () => {
    expect(texts(goodLabel())).toEqual([
      'Generic Name: Dishwash powder',
      'Net Quantity: 500 g',
      'MRP: Rs. 125.00 (Inclusive of all taxes)',
      'Unit Sale Price: Rs. 0.25 per g',
      'Mfg. Date: 11/2026',
      expect.stringMatching(/^Manufactured by: /),
      'Consumer Care: Customer Care, 14 Residency Road, Bengaluru 560025. Phone: 1800 123 4567. Email: care@example.com',
    ]);
  });

  it('works out the unit, the unit price and the wording again', () => {
    const facts = goodLabel({
      netQuantity: present(quantity({ amountMilli: 1_500_000, text: 'Approx 1500 g when packed' })),
      mrp: present({ paise: 30_000, saysInclusiveOfAllTaxes: false }),
      unitPrice: present({ paise: 1, per: 'g' }),
    });
    expect(texts(facts)).toEqual(
      expect.arrayContaining([
        'Net Quantity: 1.5 kg',
        'MRP: Rs. 300.00 (Inclusive of all taxes)',
        'Unit Sale Price: Rs. 200.00 per kg',
      ]),
    );
  });

  it('adds a unit price that was missing, but not for a single piece', () => {
    const missing = goodLabel({ unitPrice: { state: 'missing' } });
    expect(texts(missing)).toContain('Unit Sale Price: Rs. 0.25 per g');
    const onePiece = goodLabel({
      netQuantity: present(quantity({ kind: 'count', amountMilli: 1000, unitShown: 'piece' })),
    });
    expect(texts(onePiece)).toContain('Net Quantity: 1 piece');
    expect(texts(onePiece).join()).not.toContain('Unit Sale Price');
  });

  it('names the importer and country of an imported pack', () => {
    const facts = goodLabel(
      {
        importer: present({ name: 'Trail Imports', address: '3 Marol Naka, Mumbai 400059' }),
        countryOfOrigin: present({ text: 'China' }),
      },
      { imported: true },
    );
    const lines = planPanel(facts, PACKED_ON, 'imported').entries.map(({ text }) => text);
    expect(lines).toEqual(
      expect.arrayContaining([
        'Imported by: Trail Imports, 3 Marol Naka, Mumbai 400059',
        'Country of Origin: China',
        'Month and Year of Import: 11/2026',
      ]),
    );
    expect(lines.join()).not.toContain('Manufactured by');
  });

  it('names both companies when another one packs the product', () => {
    const packer = present({ name: 'Nila Packers', address: '7 Dock Road, Kochi 682001' });
    const facts = goodLabel({ packer }, { packedByAnotherCompany: true });
    const lines = planPanel(facts, PACKED_ON, 'packed').entries.map(({ text }) => text);
    expect(lines).toContain('Packed by: Nila Packers, 7 Dock Road, Kochi 682001');
    expect(lines).toContain('Date of Packing: 11/2026');
  });

  it('leaves the coloured dot to the main panel', () => {
    const facts = goodLabel({ originDot: { state: 'unknown' } }, { category: 'cosmetic' });
    expect(planPanel(facts, '2026-01-01').needs).toEqual([]);
  });

  it('leaves out contact parts that a QR code may carry', () => {
    const care = present({ name: '', address: '', phone: '1800 123 4567', email: 'a@example.com' });
    const facts = goodLabel(
      { consumerCare: care },
      { category: 'electronic', hasQrForDetails: true },
    );
    expect(texts(facts)).toContain('Consumer Care: Phone: 1800 123 4567. Email: a@example.com');
  });

  it('prints the size and the best before date, and asks for them when they are missing', () => {
    const product = { sizeMatters: true, goesOff: true };
    const words = (dimensions: string, bestBefore: string) =>
      texts(
        goodLabel(
          { dimensions: present({ text: dimensions }), bestBefore: present({ text: bestBefore }) },
          product,
        ),
      );
    expect(words('90 cm x 150 cm', '12/11/2027')).toEqual(
      expect.arrayContaining(['Dimensions: 90 cm x 150 cm', 'Best Before: 12/11/2027']),
    );
    expect(words('Size: 90 cm', 'USE BY 12/11/2027')).toEqual(
      expect.arrayContaining(['Size: 90 cm', 'USE BY 12/11/2027']),
    );
    expect(plan(goodLabel({}, product)).needs.map(({ field }) => field)).toEqual([
      'dimensions',
      'bestBefore',
    ]);
  });

  it('replaces a label with stickers on it', () => {
    const facts = goodLabel({}, {}, { source: 'photo', stickers: 'changes-details' });
    expect(plan(facts)).toMatchObject({ needs: [], facts: { stickers: 'none' } });
  });

  it('asks for what it cannot work out, and never makes it up', () => {
    const facts = goodLabel({
      maker: { state: 'missing' },
      madeOn: { state: 'unknown' },
      consumerCare: present({
        name: 'Care',
        address: '1 A Road, Pune 411001',
        phone: '',
        email: '',
      }),
    });
    expect(plan(facts).needs.map(({ field }) => field)).toEqual([
      'madeOn',
      'maker',
      'consumerCare',
    ]);
  });

  it('asks for the product name and contact when the pack has neither', () => {
    const facts = goodLabel({
      commonName: { state: 'missing' },
      consumerCare: { state: 'missing' },
    });
    expect(plan(facts).needs.map(({ field }) => field)).toEqual(['commonName', 'consumerCare']);
  });

  it('needs the quantity and MRP before it can give a unit price', () => {
    const facts = goodLabel({ mrp: { state: 'missing' }, netQuantity: { state: 'unknown' } });
    expect(plan(facts).needs.map(({ field }) => field)).toEqual(['netQuantity', 'mrp']);
  });

  it('asks for English letters, because the panel font has no others', () => {
    const facts = goodLabel({ commonName: present({ text: 'बर्तन पाउडर' }) });
    expect(plan(facts).needs).toEqual([
      { field: 'commonName', message: expect.stringContaining('English letters') },
    ]);
  });

  it('keeps the full stop of a short form before a comma', () => {
    const facts = goodLabel({
      maker: present({ name: 'Vashmo Pvt. Ltd.,', address: '1 A Road, Pune 411001.' }),
    });
    expect(texts(facts)).toContain('Manufactured by: Vashmo Pvt. Ltd., 1 A Road, Pune 411001');
  });

  it('tidies quotes, dashes and line breaks', () => {
    const facts = goodLabel({ commonName: present({ text: ' Baker’s  tray – large\n' }) });
    expect(texts(facts)).toContain("Generic Name: Baker's tray - large");
  });

  it('explains packs it cannot make a panel for', () => {
    const facts = goodLabel({}, { category: 'unsupported' });
    expect(plan(facts)).toMatchObject({ entries: [], needs: [{ message: expect.any(String) }] });
  });
});

describe('layOutPanel', () => {
  const lay = (facts: LabelFacts, widthMm = 70) => layOutPanel(plan(facts), font, widthMm);

  it('makes even the smallest letters taller than the minimum', () => {
    // 90 x 120 mm is over 100 cm2, so letters must be 2.5 mm.
    const { sizeMm } = lay(goodLabel());
    expect(sizeMm * font.lowercaseEm).toBeGreaterThan(2.53);
    expect(sizeMm * font.lowercaseEm).toBeLessThan(2.7);
  });

  it('keeps the space the rule wants around the quantity, on all four sides', () => {
    const { lines, sizeMm, widthMm } = lay(goodLabel());
    const numeral = sizeMm * font.digitEm;
    const at = lines.findIndex(({ field }) => field === 'netQuantity');
    const [above, own, below] = [lines[at - 1], lines[at], lines[at + 1]];
    if (!above || !own || !below) throw new Error('no line');
    const top = own.baselineMm - sizeMm * 0.8;
    expect(top - (above.baselineMm + sizeMm * 0.25)).toBeGreaterThan(numeral);
    expect(below.baselineMm - sizeMm * 0.8 - (own.baselineMm + sizeMm * 0.25)).toBeGreaterThan(
      numeral,
    );
    expect(own.xMm).toBeGreaterThan(2 * numeral);
    expect(widthMm - own.xMm - font.widthEm(own.text) * sizeMm).toBeGreaterThan(2 * numeral);
  });

  it('wraps long details inside the panel, and grows only for a word that cannot fit', () => {
    for (const width of [70, 100, 5]) {
      const { lines, sizeMm, widthMm, heightMm } = lay(goodLabel(), width);
      expect(widthMm).toBeGreaterThanOrEqual(width);
      if (width === 100) expect(widthMm).toBe(100);
      for (const line of lines) {
        expect(line.xMm + font.widthEm(line.text) * sizeMm).toBeLessThanOrEqual(widthMm + 1e-9);
        expect(line.baselineMm).toBeLessThan(heightMm);
      }
    }
  });

  it('keeps every word, in order', () => {
    const facts = goodLabel();
    expect(
      lay(facts, 60)
        .lines.map(({ text }) => text)
        .join(' '),
    ).toBe(texts(facts).join(' '));
  });
});

describe('any corrected label', () => {
  const words = fc
    .array(fc.stringMatching(/^[A-Za-z][A-Za-z0-9]{1,9}$/), { minLength: 3, maxLength: 6 })
    .map((list) => list.join(' '));

  it('passes every rule once its letters are laid out', () => {
    fc.assert(
      fc.property(
        fc.record({
          name: words,
          street: words,
          amountMilli: fc
            .integer({ min: 11_000, max: 90_000_000 })
            .filter((n) => n !== 1_000_000 && n !== 100_000),
          kind: fc.constantFrom('mass', 'volume', 'length', 'count'),
          paise: fc.integer({ min: 100_000, max: 10_000_000 }),
          heightMm: fc.integer({ min: 20, max: 900 }),
          widthMm: fc.integer({ min: 20, max: 900 }),
          moulded: fc.boolean(),
        }),
        ({ name, street, amountMilli, kind, paise, heightMm, widthMm }) => {
          const facts = goodLabel(
            {
              maker: present({ name, address: `${street}, Pune 411001` }),
              netQuantity: present(
                quantity({ kind, amountMilli, unitShown: 'other', text: 'one dozen' }),
              ),
              mrp: present({ paise, saysInclusiveOfAllTaxes: false }),
              unitPrice: { state: 'missing' },
            },
            {},
            { panel: { marking: 'printed', shape: 'box', heightMm, widthMm } },
          );
          const { facts: corrected, needs } = plan(facts);
          expect(needs).toEqual([]);
          const result = checkLabel(corrected, PACKED_ON);
          expect(result.status === 'checked' && result.verdict).toBe('pass');
        },
      ),
      { numRuns: 300 },
    );
  });
});
