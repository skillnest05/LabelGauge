import { PDFDocument, PDFHexString } from 'pdf-lib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Letters } from '../../src/core/rules';
import { openArtwork, type Artwork, type ArtworkPage } from '../../src/pdf/artwork';
import cases from '../fixtures/truth.json';
import labelsUrl from '../fixtures/labels.pdf?url';
import trickyUrl from '../fixtures/tricky.pdf?url';

/** The plan's target: the measuring error the rules engine allows for. */
const TOLERANCE_MM = 0.03;

type Case = {
  file: string;
  page: number;
  id: string;
  text: string;
  letters?: Partial<Extract<Letters, { state: 'measured' }>>;
  heightOnly?: boolean;
  contrast?: number;
  photo?: string;
  area?: [number, number, number, number];
  unmeasurable?: string;
  absent?: boolean;
  baselineXMm?: number;
  pageMm?: [number, number];
};

const files: Record<string, Artwork> = {};
const pages = new Map<string, ArtworkPage>();

async function load(url: string): Promise<Uint8Array> {
  return new Uint8Array(await (await fetch(url)).arrayBuffer());
}

beforeAll(async () => {
  files['labels.pdf'] = await openArtwork(await load(labelsUrl));
  files['tricky.pdf'] = await openArtwork(await load(trickyUrl));
  for (const [name, file] of Object.entries(files)) {
    for (let page = 1; page <= file.pageCount; page++) {
      pages.set(`${name} ${page}`, await file.readPage(page));
    }
  }
}, 30_000);

afterAll(async () => {
  for (const file of Object.values(files)) await file.close();
});

function pageOf({ file, page }: Case): ArtworkPage {
  const found = pages.get(`${file} ${page}`);
  if (!found) throw new Error(`${file} has no page ${page}`);
  return found;
}

const squash = (text: string) => text.replace(/\s+/g, '');
const findLine = (test: Case) =>
  pageOf(test).lines.find((line) => squash(line.text) === squash(test.text));

function lineOf(test: Case) {
  const page = pageOf(test);
  // Hindi signs may be stored in the order they are drawn, so Hindi lines are found by position.
  const isHindi = /\p{Script=Devanagari}/u.test(test.text);
  const line = isHindi ? hindiLines(page)[hindiCases.indexOf(test)] : findLine(test);
  if (!line)
    throw new Error(`"${test.text}" not found in: ${page.lines.map((l) => l.text).join(' | ')}`);
  return line;
}
const hindiLines = (page: ArtworkPage) => [...page.lines].sort((a, b) => a.box[1] - b.box[1]);

const all = cases as unknown as Case[];
const hindiCases = all.filter((test) => /\p{Script=Devanagari}/u.test(test.text));
const text = all.filter((test) => test.letters && !test.area);
const shapes = all.filter((test) => test.area);

function expectSizes(actual: Letters, test: Case) {
  if (actual.state !== 'measured') throw new Error(`not measured: ${JSON.stringify(actual)}`);
  for (const key of ['digitsMm', 'capitalsMm', 'lowercaseMm', 'otherScriptsMm'] as const) {
    const expected = test.letters?.[key];
    if (expected === undefined) expect(actual[key], key).toBeUndefined();
    else
      expect(Math.abs((actual[key] ?? 0) - expected), `${key} of ${test.id}`).toBeLessThan(
        TOLERANCE_MM,
      );
  }
  if (test.heightOnly) return;
  for (const key of ['narrowest', 'narrowestOther'] as const) {
    const [size, expected] = [actual[key], test.letters?.[key]];
    if (!expected) continue;
    if (!size) throw new Error(`${key} of ${test.id} is missing`);
    // Two letters can be equally narrow, so this compares the shape, scaled to one height.
    const width = (size.widthMm / size.heightMm) * expected.heightMm;
    expect(Math.abs(width - expected.widthMm), `${key} of ${test.id}`).toBeLessThan(TOLERANCE_MM);
  }
}

describe('letter sizes', () => {
  it.each(text)('$file: $id', (test) => {
    expectSizes(lineOf(test).letters, test);
  });
});

describe('text turned into shapes', () => {
  it.each(shapes)('$id', async (test) => {
    if (!test.area) throw new Error('no area');
    const result = await pageOf(test).measureShapes(test.area, test.text);
    expectSizes(result.letters, test);
    expect(result.contrastRatio).toBeCloseTo(test.contrast ?? 0, 0);
  });

  it('gives no answer when the text does not match the shapes', async () => {
    const test = shapes[0];
    if (!test?.area) throw new Error('no area');
    const result = await pageOf(test).measureShapes(test.area, 'NET 5000');
    expect(result.letters).toEqual({ state: 'unmeasurable', reason: 'unknown-letters' });
  });

  it('gives no answer for an empty area', async () => {
    const page = pages.get('tricky.pdf 4');
    const result = await page?.measureShapes([80, 5, 20, 10], '500');
    expect(result?.letters.state).toBe('unmeasurable');
  });
});

describe('contrast', () => {
  it.each(text.filter((test) => test.contrast))('$id', async (test) => {
    const ratio = await pageOf(test).measureContrast(lineOf(test));
    expect(ratio).toBeDefined();
    // Allows for one step of rounding in each colour.
    expect(Math.abs((ratio ?? 0) - (test.contrast ?? 0)) / (test.contrast ?? 1)).toBeLessThan(0.03);
  });

  it('uses the worst part of a photo', async () => {
    const [dark, busy] = await Promise.all(
      ['dark', 'busy'].map(async (photo) => {
        const test = text.find((item) => item.photo === photo);
        if (!test) throw new Error('no photo case');
        return pageOf(test).measureContrast(lineOf(test));
      }),
    );
    expect(dark).toBeGreaterThan(8);
    expect(busy).toBeLessThan(3);
  });
});

describe('text that is not printed or cannot be measured', () => {
  it.each(all.filter((test) => test.absent))('leaves out $id', (test) => {
    expect(findLine(test)).toBeUndefined();
  });

  it.each(all.filter((test) => test.unmeasurable))('refuses to measure $id', (test) => {
    expect(lineOf(test).letters).toEqual({ state: 'unmeasurable', reason: test.unmeasurable });
  });

  it('finds no text in a scan', () => {
    expect(pages.get('tricky.pdf 4')?.lines).toEqual([]);
  });
});

describe('position on the page', () => {
  it('follows page turning, cropping and units', () => {
    const test = all.find((item) => item.id === 'page-setup');
    if (!test?.pageMm || !test.baselineXMm) throw new Error('no case');
    const page = pageOf(test);
    expect(page.widthMm).toBeCloseTo(test.pageMm[0], 1);
    expect(page.heightMm).toBeCloseTo(test.pageMm[1], 1);
    expect(lineOf(test).box[0]).toBeGreaterThan(test.baselineXMm - 2);
    expect(lineOf(test).box[0]).toBeLessThan(test.baselineXMm + 2);
  });

  it('does not let spaces stretch the box', () => {
    const test = all.find((item) => item.id === 'cmyk');
    if (!test?.letters?.narrowestOther) throw new Error('no case');
    // "Ink 100K 20" has nothing below the line, so its box is as tall as the k.
    expect(lineOf(test).box[3]).toBeCloseTo(test.letters.narrowestOther.heightMm, 1);
  });

  it('gives a box that fits the letters', () => {
    const test = all.find((item) => item.id === 'sans-6mm');
    if (!test) throw new Error('no case');
    const [x, y, width, height] = lineOf(test).box;
    expect(x).toBeGreaterThan(5);
    expect(x).toBeLessThan(7);
    expect(y).toBeGreaterThan(16);
    expect(width).toBeGreaterThan(30);
    expect(height).toBeGreaterThan(6);
    expect(height).toBeLessThan(9);
  });
});

describe('files that cannot be read', () => {
  it.each([
    ['not-a-pdf', new TextEncoder().encode('Just some text, not a PDF at all.')],
    ['not-a-pdf', new Uint8Array()],
    ['too-large', new Uint8Array(25 * 1024 * 1024 + 1)],
  ])('reports %s', async (code, data) => {
    await expect(openArtwork(data)).rejects.toMatchObject({ code });
  });

  it('reports a file with more than 10 pages', async () => {
    const doc = await PDFDocument.create();
    for (let i = 0; i < 10; i++) doc.addPage();
    const ten = await openArtwork(await doc.save());
    expect(ten.pageCount).toBe(10);
    await ten.close();
    doc.addPage();
    await expect(openArtwork(await doc.save())).rejects.toMatchObject({ code: 'too-many-pages' });
  });

  it('reports a file locked with a password', async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    const { context } = doc;
    const bytes = context.obj([]);
    const id = PDFHexString.of('00'.repeat(16));
    bytes.push(id);
    bytes.push(id);
    context.trailerInfo.ID = bytes;
    context.trailerInfo.Encrypt = context.register(
      context.obj({
        Filter: 'Standard',
        V: 1,
        R: 2,
        P: -4,
        O: PDFHexString.of('11'.repeat(32)),
        U: PDFHexString.of('22'.repeat(32)),
      }),
    );
    const locked = await doc.save({ useObjectStreams: false });
    await expect(openArtwork(locked)).rejects.toMatchObject({ code: 'password' });
  });

  it('stops when a file takes too long', async () => {
    const data = await load(labelsUrl);
    await expect(openArtwork(data, { timeLimitMs: 0 })).rejects.toMatchObject({ code: 'too-slow' });
  });

  it('reports a page that does not exist as damaged', async () => {
    const file = await openArtwork(await load(trickyUrl));
    await expect(file.readPage(99)).rejects.toMatchObject({ code: 'damaged' });
    await file.close();
  });

  it('leaves the file it was given usable', async () => {
    const data = await load(trickyUrl);
    const size = data.length;
    const file = await openArtwork(data);
    await file.close();
    expect(data.length).toBe(size);
  });
});
