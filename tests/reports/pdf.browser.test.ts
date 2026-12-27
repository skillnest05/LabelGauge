import { beforeAll, describe, expect, it } from 'vitest';
import { checkLabel } from '../../src/core/rules';
import { openArtwork } from '../../src/pdf/artwork';
import type { Block } from '../../src/reports/blocks';
import { checkBlocks } from '../../src/reports/check-report';
import { pdfFile, type ReportFonts } from '../../src/reports/pdf';
import { goodLabel, PACKED_ON, present } from '../rules/helpers';

let fonts: ReportFonts;
beforeAll(async () => {
  const load = async (name: string) =>
    new Uint8Array(await (await fetch(`/report-fonts/${name}.woff`)).arrayBuffer());
  fonts = {
    latin: { regular: await load('latin-400'), bold: await load('latin-700') },
    hindi: { regular: await load('devanagari-400'), bold: await load('devanagari-700') },
  };
});

/** The text of every page, as another program reads it. */
async function pagesOf(blocks: Block[]): Promise<string[]> {
  const artwork = await openArtwork(await pdfFile('Report', blocks, fonts));
  const pages: string[] = [];
  for (let number = 1; number <= artwork.pageCount; number++) {
    const { lines, widthMm, heightMm } = await artwork.readPage(number);
    expect([Math.round(widthMm), Math.round(heightMm)]).toEqual([210, 297]);
    for (const { box } of lines) {
      expect(box[0]).toBeGreaterThan(19);
      expect(box[0] + box[2]).toBeLessThan(191.5);
      expect(box[1] + box[3]).toBeLessThan(287);
    }
    pages.push(lines.map(({ text }) => text).join('\n'));
  }
  await artwork.close();
  return pages;
}

async function photo(width: number, height: number): Promise<Uint8Array> {
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext('2d')?.fillRect(0, 0, width, height);
  const file = await canvas.convertToBlob({ type: 'image/jpeg' });
  return new Uint8Array(await file.arrayBuffer());
}

describe('a PDF report', () => {
  it('has the whole check as text', async () => {
    const facts = goodLabel({
      mrp: { state: 'missing' },
      commonName: present({ text: 'Soap 😀 चाय मसाला ₹50' }),
    });
    const [first = '', ...others] = await pagesOf(
      checkBlocks('Soap', checkLabel(facts, PACKED_ON), facts),
    );
    for (const text of ['Problems', 'MRP', 'Fail', 'Rule 6(1)(e)', 'Page 1 of']) {
      expect(first).toContain(text);
    }
    const all = [first, ...others].join('\n');
    expect(all).toContain('Not on the label');
    // A letter that no font has is not dropped in silence.
    expect(all).toContain('Soap ?');
    expect(all).toContain('चाय');
    expect(all).toContain('₹50');
    expect(all).toContain(`Page ${others.length + 1} of ${others.length + 1}`);
  });

  it('repeats the head of a table on the next page, and keeps rows whole', async () => {
    const rows = Array.from({ length: 60 }, (_, i) => [`Row ${i + 1}`, 'One\nTwo']);
    const pages = await pagesOf([{ is: 'table', head: ['Name', 'Lines'], widths: [1, 2], rows }]);
    expect(pages.length).toBeGreaterThan(1);
    for (const page of pages) {
      expect(page).toContain('Name');
      expect(page.match(/Row/g)?.length).toBe(page.match(/Two/g)?.length);
    }
  });

  it('goes on with a very long note on the next page, and cuts long words', async () => {
    const note = Array.from({ length: 90 }, (_, i) => `Line ${i + 1}.`).join('\n');
    const pages = await pagesOf([
      { is: 'text', text: `https://example.com/${'long-address/'.repeat(20)}` },
      { is: 'table', widths: [30, 70], rows: [['Note', { text: 'Said', note }]] },
    ]);
    expect(pages).toHaveLength(3);
    const text = pages.join('\n');
    for (let i = 1; i <= 90; i++) expect(text).toContain(`Line ${i}.`);
  });

  it('puts two upright photos on a page', async () => {
    const data = await photo(300, 400);
    const block = (i: number): Block => ({ is: 'photo', data, description: `Photo ${i}` });
    const pages = await pagesOf([block(1), block(2), block(3)]);
    expect(pages.map((page) => page.match(/Photo \d/g))).toEqual([
      ['Photo 1', 'Photo 2'],
      ['Photo 3'],
    ]);
  });
});
