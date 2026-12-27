import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ReadLine } from '../../src/core/photo/lines';
import { drawPhoto, loadReader, type TextReader } from '../../src/photo/reader';

/** The app runs the reader next to the page. Here it runs in the page, so its parts can be tested. */
const LONG = 60_000;
let reader: TextReader;
const photos: ImageBitmap[] = [];
beforeAll(async () => {
  reader = await loadReader('/reader/');
}, LONG);
afterAll(() => photos.forEach((photo) => photo.close()));

const LINES = ['Net Quantity: 250 g', 'Mfg. Date: 11/2026', 'Tarana Crafts Pvt. Ltd., Pune'];

/** A label whose letters stand `drop` lower at the sides than in the middle. */
async function photoOf({ turns = 0, tilt = 0, drop = 0 } = {}): Promise<ImageBitmap> {
  const canvas = new OffscreenCanvas(900, 700);
  const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, 900, 700);
  context.fillStyle = '#000';
  context.font = '36px Arial';
  context.translate(450, 350);
  context.rotate(tilt);
  for (const [i, text] of LINES.entries()) {
    let x = -context.measureText(text).width / 2;
    for (const letter of text) {
      const wide = context.measureText(letter).width;
      const across = (x + wide / 2) / 300;
      context.save();
      context.translate(x, i * 130 - 130 + drop * across ** 2);
      context.rotate(Math.atan((2 * drop * across) / 300));
      context.fillText(letter, 0, 0);
      context.restore();
      x += wide;
    }
  }
  const upright = canvas.transferToImageBitmap();
  if (turns === 0) return kept(upright);
  const turned = turns % 2 === 1 ? new OffscreenCanvas(700, 900) : new OffscreenCanvas(900, 700);
  const paper = turned.getContext('2d') as OffscreenCanvasRenderingContext2D;
  paper.translate(turned.width / 2, turned.height / 2);
  paper.rotate((turns * Math.PI) / 2);
  paper.drawImage(upright, -450, -350);
  return kept(turned.transferToImageBitmap());
}

function kept(photo: ImageBitmap): ImageBitmap {
  photos.push(photo);
  return photo;
}

const textsOf = (lines: ReadLine[]) =>
  [...lines]
    .sort((a, b) => a.baseline.y0 - b.baseline.y0)
    .map(({ words }) => words.map(({ text }) => text).join(' '));

/** Clear text on white, and a stamp in the colour given on a dark field below it. */
async function photoWithStamp(colour: string): Promise<ImageBitmap> {
  const canvas = new OffscreenCanvas(900, 700);
  const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, 900, 700);
  context.fillStyle = '#303848';
  context.fillRect(100, 380, 700, 240);
  context.font = '36px Arial';
  context.fillStyle = '#000';
  LINES.forEach((text, i) => context.fillText(text, 200, 90 + i * 100));
  context.fillStyle = colour;
  context.fillText('MRP 125.00 PKD 11/2026', 200, 510);
  return kept(canvas.transferToImageBitmap());
}

describe('the photo reader', () => {
  it('reads a faint stamp on a dark field', { timeout: LONG }, async () => {
    const { lines } = await reader.read(await photoWithStamp('#3f485a'));
    expect(textsOf(lines).join(' ')).toContain('125.00');
    expect(textsOf(lines).join(' ')).toContain(LINES[0]);
  });

  it.each([0, 1, 2, 3])(
    'reads a photo after %i quarter turns',
    { timeout: LONG },
    async (turns) => {
      const read = await reader.read(await photoOf({ turns }));
      expect(textsOf(read.lines)).toEqual(LINES);
      expect((read.turns + turns) % 4).toBe(0);
    },
  );

  it('makes tilted lines level, in the photo as well', { timeout: LONG }, async () => {
    const photo = await photoOf({ tilt: 0.12 });
    const { lines, ...position } = await reader.read(photo);
    expect(textsOf(lines)).toEqual(LINES);
    expect(position.tilt).toBeCloseTo(0.12, 1);
    for (const { baseline } of lines) expect(Math.abs(baseline.y1 - baseline.y0)).toBeLessThan(25);

    // A word is where the reader says: there is ink inside its box, and none just above the line.
    const [word] = lines.flatMap(({ words }) => words).filter(({ text }) => text === 'Quantity:');
    const { x0, y0, x1, y1 } = word?.bbox ?? { x0: 0, y0: 0, x1: 1, y1: 1 };
    const context = drawPhoto(photo, position).getContext(
      '2d',
    ) as OffscreenCanvasRenderingContext2D;
    const darkest = (top: number, bottom: number) =>
      context.getImageData(x0, top, x1 - x0, bottom - top).data.reduce((a, b) => Math.min(a, b));
    expect(darkest(y0, y1)).toBeLessThan(60);
    expect(darkest(y0 - 60, y0 - 40)).toBeGreaterThan(200);
  });

  it('follows lines that bend, as on a bottle', { timeout: LONG }, async () => {
    const { lines } = await reader.read(await photoOf({ drop: 50 }));
    expect(textsOf(lines)).toEqual(LINES);
  });

  it.each([
    ['up', -1],
    ['down', 1],
  ] as const)('reads text on its side: %s', { timeout: LONG }, async (way, side) => {
    const canvas = new OffscreenCanvas(900, 700);
    const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, 900, 700);
    context.fillStyle = '#000';
    context.font = '36px Arial';
    LINES.forEach((text, i) => context.fillText(text, 60, 200 + i * 130));
    context.translate(780, 350);
    context.rotate((side * Math.PI) / 2);
    context.fillText('8901234567894', -120, 0);
    const read = await reader.read(kept(canvas.transferToImageBitmap()));
    expect(textsOf(read.lines)).toEqual(LINES);
    expect(textsOf(read.sideways[way])).toEqual(['8901234567894']);
  });

  it('finds very large letters', { timeout: LONG }, async () => {
    const canvas = new OffscreenCanvas(900, 700);
    const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, 900, 700);
    context.fillStyle = '#000';
    context.font = '300px Arial';
    context.fillText('210', 180, 450);
    const { lines } = await reader.read(kept(canvas.transferToImageBitmap()));
    expect(textsOf(lines)).toEqual(['210']);
  });

  it('finds nothing on an empty photo', { timeout: LONG }, async () => {
    const empty = new OffscreenCanvas(300, 200);
    empty.getContext('2d')?.fillRect(0, 0, 300, 200);
    expect((await reader.read(kept(empty.transferToImageBitmap()))).lines).toEqual([]);
  });

  it('stops when its files are not there', async () => {
    await expect(loadReader('/nowhere/')).rejects.toThrow();
  });
});
