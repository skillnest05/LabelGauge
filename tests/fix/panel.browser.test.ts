import { describe, expect, it } from 'vitest';
import { planPanel } from '../../src/core/fix';
import type { LabelFacts, LabelFields } from '../../src/core/rules';
import { makePanel, PanelError } from '../../src/pdf/panel';
import { readLabel } from '../../src/pdf/read-label';
import { openArtwork } from '../../src/pdf/artwork';
import { goodLabel, PACKED_ON, present, quantity } from '../rules/helpers';
import fontUrl from '../../node_modules/@fontsource/lato/files/lato-latin-400-normal.woff?url';

const font = async () => new Uint8Array(await (await fetch(fontUrl)).arrayBuffer());
const make = async (facts: LabelFacts, widthMm = 80) =>
  makePanel(planPanel(facts, PACKED_ON), PACKED_ON, widthMm, await font());
const box = (heightMm: number, widthMm: number, marking: 'printed' | 'moulded' = 'printed') => ({
  panel: { marking, shape: 'box' as const, heightMm, widthMm },
});

/** Packs of each kind of quantity, each letter size in the rule, and an import. */
const PACKS: [name: string, facts: LabelFacts][] = [
  ['a small printed pack', goodLabel({}, {}, box(60, 60))],
  ['a medium printed pack', goodLabel()],
  ['a large printed pack', goodLabel({}, {}, box(300, 250))],
  ['a very large printed pack', goodLabel({}, {}, box(700, 500))],
  ['a moulded pack', goodLabel({}, {}, box(120, 90, 'moulded'))],
  [
    'litres',
    goodLabel({ netQuantity: present(quantity({ kind: 'volume', amountMilli: 2_500_000 })) }),
  ],
  [
    'metres',
    goodLabel({ netQuantity: present(quantity({ kind: 'length', amountMilli: 1_050_000 })) }),
  ],
  ['pieces', goodLabel({ netQuantity: present(quantity({ kind: 'count', amountMilli: 10_000 })) })],
  [
    'an import',
    goodLabel(
      {
        importer: present({ name: 'Trail Imports', address: '3 Marol Naka, Mumbai 400059' }),
        countryOfOrigin: present({ text: 'China' }),
      },
      { imported: true },
    ),
  ],
  [
    'awkward letters',
    goodLabel({
      commonName: present({ text: 'Café <b>"Office" & Waffle</b> mix' }),
      maker: present({ name: 'J & J Jaffles Pvt. Ltd.', address: "4/1 O'Brien Road, Pune 411001" }),
    }),
  ],
];

describe('makePanel', () => {
  it.each(PACKS)('makes a panel for %s that passes when it is measured again', async (_, facts) => {
    const { result, widthMm, heightMm, reading } = await make(facts);
    expect(
      result.status === 'checked' &&
        result.findings.filter((f) => f.verdict !== 'pass' && f.verdict !== 'not-applicable'),
    ).toEqual([]);
    expect(reading.widthMm).toBeCloseTo(widthMm, 2);
    expect(reading.heightMm).toBeCloseTo(heightMm, 2);
  });

  it.each(PACKS)('is read correctly by the label finder: %s', async (_, facts) => {
    const { pdf } = await make(facts);
    const { fields } = planPanel(facts, PACKED_ON).facts;
    const { suggestions } = await readLabel(await openArtwork(pdf));
    const wanted = <K extends keyof LabelFields>(name: K) => {
      const field = fields[name];
      return field.state === 'present' ? field.value : undefined;
    };
    const { amountMilli, unitShown, kind } = wanted('netQuantity') as ReturnType<typeof quantity>;
    expect(suggestions.netQuantity[0]?.value).toMatchObject({ amountMilli, unitShown, kind });
    expect(suggestions.mrp[0]?.value).toMatchObject({
      paise: 12500,
      saysInclusiveOfAllTaxes: true,
    });
    expect(suggestions.unitPrice[0]?.value).toMatchObject(wanted('unitPrice') ?? {});
    expect(suggestions.madeOn[0]?.value).toMatchObject({ month: 11, year: 2026 });
    expect(suggestions.consumerCare[0]?.value.email).toBe('care@example.com');
  });

  it('gives a drawing with shapes for letters, safe text and the real size', async () => {
    const { svg, widthMm, heightMm } = await make((PACKS.at(-1) as (typeof PACKS)[number])[1]);
    const drawing = new DOMParser().parseFromString(svg, 'image/svg+xml');
    expect(drawing.querySelector('parsererror')).toBeNull();
    const root = drawing.documentElement;
    expect(root.getAttribute('width')).toBe(`${widthMm.toFixed(2)}mm`);
    expect(root.getAttribute('height')).toBe(`${heightMm.toFixed(2)}mm`);
    expect(root.querySelector('b, text, script')).toBeNull();
    expect(root.querySelector('desc')?.textContent).toContain('Café <b>"Office" & Waffle</b> mix');

    // The drawing on screen matches the letters in the PDF: digits are at least 2.5 mm.
    document.body.append(root);
    const mrp = root.querySelector<SVGPathElement>('path[data-field="mrp"]');
    expect(mrp?.getBBox().height).toBeGreaterThan(2.5);
    root.remove();
  });

  it('refuses to hand over a panel that would not pass', async () => {
    const plan = planPanel(goodLabel(), PACKED_ON);
    const tooSmall = { ...plan, minimumLetterMm: 1 };
    await expect(makePanel(tooSmall, PACKED_ON, 80, await font())).rejects.toThrow(PanelError);
    const missing = planPanel(goodLabel({ maker: { state: 'missing' } }), PACKED_ON);
    await expect(makePanel(missing, PACKED_ON, 80, await font())).rejects.toThrow(PanelError);
  });
});
