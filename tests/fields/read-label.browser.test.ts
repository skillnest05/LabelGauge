import { describe, expect, it } from 'vitest';
import { checkLabel, type LabelFacts } from '../../src/core/rules';
import { openArtwork, type TextPart } from '../../src/pdf/artwork';
import { measureMarkedShapes, readPages, type LabelReading } from '../../src/pdf/read-label';
import cases from '../fixtures/truth.json';
import labelsUrl from '../fixtures/labels.pdf?url';
import { goodLabel, PACKED_ON } from '../rules/helpers';
import { labelsIn, open } from './score';

async function read(id: string): Promise<LabelReading> {
  const label = labelsIn('practice').find((item) => item.id === id);
  if (!label) throw new Error(`no label ${id}`);
  const artwork = await open(label.file);
  return readPages(await Promise.all(label.pages.map((page) => artwork.readPage(page))));
}

describe('readPages', () => {
  it('measures the letters, contrast and clear space of the quantity', async () => {
    const { suggestions } = await read('one-detail-per-line');
    const [quantity] = suggestions.netQuantity;
    expect(quantity?.value).toMatchObject({ amountMilli: 500_000, text: 'Net Qty: 500 g' });
    // Noto Sans digits are 0.734 of the font size, which is 2.6 mm here.
    expect(quantity?.letters).toMatchObject({ digitsMm: expect.closeTo(0.734 * 2.6, 1) });
    expect(quantity?.value.contrastRatio).toBeCloseTo(21, 0);
    // The MRP line is 6 mm lower and the product name about 7.7 mm higher, less the letters between.
    expect(quantity?.value.clearSpace).toMatchObject({
      aboveMm: expect.closeTo(5.7, 0),
      belowMm: expect.closeTo(3.4, 0),
      leftMm: null,
      rightMm: null,
      hasGraphics: false,
    });
    expect(quantity?.evidence).toMatchObject({ page: 1 });
  });

  it('counts other text on the same line', async () => {
    const { suggestions } = await read('one-dense-paragraph');
    const { text, clearSpace } = suggestions.netQuantity[0]?.value ?? {};
    expect(text).toBe('Net Weight: 250 g when packed');
    expect(clearSpace?.leftMm).toBeLessThan(1);
    expect(clearSpace?.rightMm).toBeLessThan(1);
  });

  it('prefers the captioned quantity and marks the other as a guess', async () => {
    const { suggestions, pages } = await read('front-and-back');
    expect(pages).toHaveLength(2);
    expect(
      suggestions.netQuantity.map((item) => [item.value.text, item.isGuess, item.evidence.page]),
    ).toEqual([
      ['Net Vol. 1 L', false, 2],
      ['1 L', true, 1],
    ]);
  });

  it('still measures the clear space when the numerals cannot be measured', async () => {
    const { suggestions } = await read('hindi-only');
    expect(suggestions.netQuantity[0]?.letters).not.toHaveProperty('digitsMm');
    expect(suggestions.netQuantity[0]?.value.clearSpace).toMatchObject({ leftMm: null });
  });

  it('leaves out the clear space of a slanted quantity', async () => {
    const artwork = await open(labelsIn('practice')[0]?.file ?? '');
    const page = await artwork.readPage(1);
    const slanted = page.lines.map((line) => ({ ...line, angle: 20 }));
    // The page finds its letters by line, so the slanted copies stand in for the real lines.
    const real = (parts: TextPart[]) =>
      parts.map((part) => ({ ...part, line: page.lines[slanted.indexOf(part.line)] ?? part.line }));
    const { suggestions } = await readPages([
      {
        ...page,
        lines: slanted,
        measure: (parts) => page.measure(real(parts)),
        measureContrast: (parts) => page.measureContrast(real(parts as TextPart[])),
      },
    ]);
    expect(suggestions.netQuantity[0]?.letters.state).toBe('measured');
    expect(suggestions.netQuantity[0]?.value).not.toHaveProperty('clearSpace');
  });

  it('keeps the text that belongs to no detail', async () => {
    const { otherText } = await read('one-detail-per-line');
    // The MRP is only the caption and the price, so its box stays tight around them.
    expect(otherText).toBe('SHINO\n(Inclusive of all taxes)');
  });

  it('leads to the right verdict once the user confirms the details', async () => {
    const { suggestions, otherText } = await read('one-detail-per-line');
    const present = <T>(items: T[]) => ({ state: 'present' as const, ...(items[0] as T) });
    const facts: LabelFacts = goodLabel(
      {
        maker: present(suggestions.maker),
        commonName: present(suggestions.commonName),
        netQuantity: present(suggestions.netQuantity),
        madeOn: present(suggestions.madeOn),
        mrp: present(suggestions.mrp),
        unitPrice: present(suggestions.unitPrice),
        consumerCare: present(suggestions.consumerCare),
      },
      {},
      { otherText, panel: { marking: 'printed', shape: 'box', heightMm: 90, widthMm: 120 } },
    );
    const result = checkLabel(facts, PACKED_ON);
    if (result.status !== 'checked') throw new Error(result.status);
    const failed = result.findings.filter((finding) => finding.verdict === 'fail');
    // Everything is on the label, but 1.9 mm letters are too small for a 108 cm2 panel.
    expect(new Set(failed.map((finding) => finding.ruleId))).toEqual(new Set(['LG-12']));
  });
});

describe('measureMarkedShapes', () => {
  it('measures contrast only for the details whose rule needs it', async () => {
    const shape = cases.find((item) => 'area' in item && item.file === 'labels.pdf');
    if (!shape || !('area' in shape)) throw new Error('no shapes');
    const data = await (await fetch(labelsUrl)).arrayBuffer();
    const page = await (await openArtwork(new Uint8Array(data))).readPage(shape.page);
    const area = shape.area as [number, number, number, number];
    const quantity = await measureMarkedShapes('netQuantity', page, 2, area, shape.text);
    expect(quantity).toMatchObject({
      letters: { state: 'measured' },
      evidence: { page: 2, box: area },
      contrastRatio: expect.any(Number),
    });
    // Nearby text may also be shapes, so the space around it is never claimed to be clear.
    expect(quantity).not.toHaveProperty('clearSpace');
    const maker = await measureMarkedShapes('maker', page, 2, area, shape.text);
    expect(maker).not.toHaveProperty('contrastRatio');
  });
});
