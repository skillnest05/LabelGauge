import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { openArtwork } from '../../src/pdf/artwork';
import { readLabel } from '../../src/pdf/read-label';
import fontUrl from '../../node_modules/@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff?url';

const PT = 72 / 25.4;
type Rect = [x: number, y: number, width: number, height: number];

/** A 100 x 60 mm label with "Net Qty: 500 g" at 40, 30 mm in 4 mm type, and some green boxes. */
async function read({ boxes = [], behind }: { boxes?: Rect[]; behind?: Rect }) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(await (await fetch(fontUrl)).arrayBuffer(), {
    subset: true,
  });
  for (const isLabel of [false, true]) {
    const page = pdf.addPage([100 * PT, 60 * PT]);
    if (!isLabel) continue;
    for (const [x, y, width, height] of behind ? [behind, ...boxes] : boxes) {
      page.drawRectangle({
        x: x * PT,
        y: (60 - y - height) * PT,
        width: width * PT,
        height: height * PT,
        color: rgb(0.7, 0.9, 0.7),
      });
    }
    page.drawText('Net Qty: 500 g', { x: 40 * PT, y: 30 * PT, size: 4 * PT, font });
  }
  const reading = await readLabel(await openArtwork(await pdf.save()));
  return { reading, space: reading.suggestions.netQuantity[0]?.value.clearSpace };
}

describe('readLabel', () => {
  it('reads every page of a file, and keeps its real size', async () => {
    const { reading } = await read({});
    expect(reading.pages).toEqual([
      { widthMm: expect.closeTo(100, 3), heightMm: expect.closeTo(60, 3) },
      { widthMm: expect.closeTo(100, 3), heightMm: expect.closeTo(60, 3) },
    ]);
    expect(reading.suggestions.netQuantity[0]?.evidence.page).toBe(2);
  });

  it('accepts a quantity on blank paper or on one flat colour', async () => {
    expect((await read({})).space).toMatchObject({ hasGraphics: false });
    expect((await read({ behind: [0, 0, 100, 60] })).space).toMatchObject({ hasGraphics: false });
  });

  it('notices a picture inside the space, but not one further away', async () => {
    // The numerals are 2.9 mm high, so the rule wants 2.9 mm below and 5.9 mm to the left.
    expect((await read({ boxes: [[40, 32, 20, 5]] })).space).toMatchObject({ hasGraphics: true });
    expect((await read({ boxes: [[30, 27, 5, 3]] })).space).toMatchObject({ hasGraphics: true });
    expect((await read({ boxes: [[40, 35, 20, 5]] })).space).toMatchObject({ hasGraphics: false });
  });
});
