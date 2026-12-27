import font from '@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff?url';
import { beforeAll, expect, it } from 'vitest';
import { answersFrom } from '../../src/checker/draft';
import { PhotoError, readPhotos } from '../../src/photo/read-photos';
import { PHOTOS } from '../../src/site/accuracy';
import { practice, scoreAll, unseen, type Label } from './score';
import packUrl from './pack.jpg?url';
import { SHOTS, type Shot } from './take-photo';

const pack = async () => (await fetch(packUrl)).blob();
const LONG = 90_000;
/** Reading many photos is slow, so `npm run test:photos` has its own job on GitHub. */
const whenAll = it.runIf(import.meta.env.MODE === 'photos');

// Every computer has other fonts, and how sure the reader is depends on the font.
beforeAll(async () => {
  document.fonts.add(await new FontFace('Test', `url(${font})`).load());
});

async function drawing(paint?: (context: CanvasRenderingContext2D) => void): Promise<Blob> {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [900, 700];
  const context = canvas.getContext('2d') as CanvasRenderingContext2D;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, 900, 700);
  context.fillStyle = '#000';
  context.font = '40px Test';
  paint?.(context);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob as Blob)));
}

it('fills in the details from a photo, and measures only contrast', { timeout: LONG }, async () => {
  const seen: number[] = [];
  const { pages, reading, close } = await readPhotos([await pack()], {
    onPhoto: (number) => seen.push(number),
  });
  const { mrp, netQuantity, madeOn, consumerCare } = answersFrom(reading.suggestions);
  expect(mrp).toMatchObject({ answer: 'present', values: { rupees: '156.00', inclusive: 'yes' } });
  expect(netQuantity.values).toMatchObject({ amount: '975', unit: 'ml' });
  expect(madeOn.values).toMatchObject({ month: '11', year: '2026' });
  expect(consumerCare.values).toMatchObject({ email: 'care@nirjal.example.com' });
  expect(seen).toEqual([1]);

  const [page] = pages;
  expect(page?.isPhoto).toBe(true);
  expect(mrp.mark?.letters).toEqual({ state: 'unmeasurable', reason: 'photo' });
  // Contrast needs no real size. Sizes and space do.
  const mrpFound = reading.suggestions.mrp[0]?.value as { contrastRatio?: number };
  expect(mrpFound.contrastRatio).toBeGreaterThan(4.5);
  expect(reading.suggestions.netQuantity[0]?.value).not.toHaveProperty('clearSpace');
  expect(page?.measure([])).toEqual({ letters: mrp.mark?.letters, box: undefined });
  const box = [0, 0, 1, 1] as [number, number, number, number];
  expect(await page?.measureShapes(box, 'MRP')).toEqual({ letters: mrp.mark?.letters });
  expect(await page?.hasGraphics(box)).toBe(false);
  const line = reading.lines[0]?.line;
  expect(line && (await page?.measureContrast([{ line, start: 0, end: 1 }]))).toBeUndefined();

  const picture = await page?.draw([10, 10, 50, 20], 4);
  expect([picture?.width, picture?.height]).toEqual([200, 80]);
  close();
});

whenAll.each([1, 2, 3])(
  'reads a photo after %i quarter turns',
  { timeout: LONG },
  async (turns) => {
    const label = practice[0] as Label;
    const { total } = await scoreAll([label], [{ ...(SHOTS[0] as Shot), turns }]);
    expect(total.right / total.boxes).toBeGreaterThan(0.8);
    expect(total.wrong + total.invented).toBe(0);
  },
);

it('puts details from several photos together', { timeout: LONG }, async () => {
  const front = await drawing((context) =>
    context.fillText('MRP Rs. 90.00 (incl. of all taxes)', 60, 200),
  );
  const back = await drawing((context) => context.fillText('Net Quantity: 250 g', 60, 200));
  const { pages, reading, close } = await readPhotos([front, back]);
  const { mrp, netQuantity } = answersFrom(reading.suggestions);
  expect(pages).toHaveLength(2);
  expect([mrp.values.rupees, mrp.mark?.evidence.page]).toEqual(['90.00', 1]);
  expect([netQuantity.values.amount, netQuantity.mark?.evidence.page]).toEqual(['250', 2]);
  close();
});

it('asks about a price without a rupee sign', { timeout: LONG }, async () => {
  const photo = await drawing((context) => {
    context.fillText('MRP 260.00 (incl. of all taxes)', 60, 200);
    context.fillText('Net Quantity: 250 g', 60, 300);
  });
  const { reading, close } = await readPhotos([photo]);
  const { mrp, netQuantity } = answersFrom(reading.suggestions);
  expect(mrp).toMatchObject({ answer: 'unknown', values: { rupees: '260.00' } });
  expect(netQuantity.answer).toBe('present');
  close();
});

it(
  'trusts a price without a rupee sign that fits the price per unit',
  { timeout: LONG },
  async () => {
    const label = (price: string) =>
      drawing((context) => {
        context.fillText(`MRP ${price} (incl. of all taxes)`, 60, 200);
        context.fillText('Net Quantity: 250 g', 60, 300);
        context.fillText('Unit Sale Price: 1.04 per g', 60, 400);
      });
    const read = async (price: string) => {
      const { reading, close } = await readPhotos([await label(price)]);
      close();
      return answersFrom(reading.suggestions);
    };
    const fitting = await read('260.00');
    expect([fitting.mrp.answer, fitting.unitPrice.answer]).toEqual(['present', 'present']);
    // As if ₹ had been read as a 7.
    const wrong = await read('7260.00');
    expect([wrong.mrp.answer, wrong.unitPrice.answer]).toEqual(['unknown', 'unknown']);
  },
);

it('asks about a missing unit, which may only be hard to read', { timeout: LONG }, async () => {
  const photo = await drawing((context) => {
    context.fillText('Net Quantity: 250', 60, 200);
    context.fillText('Unit Sale Price: Rs. 0.36 per', 60, 400);
    context.fillText('MRP Rs. 90.00 (incl. of all taxes)', 60, 300);
  });
  const { reading, close } = await readPhotos([photo]);
  const { mrp, netQuantity, unitPrice } = answersFrom(reading.suggestions);
  expect(netQuantity).toMatchObject({ answer: 'unknown', values: { amount: '250' } });
  expect(unitPrice.answer).toBe('unknown');
  expect(mrp.answer).toBe('present');
  close();
});

it('says why photos cannot be used', { timeout: LONG }, async () => {
  const problem = async (files: Blob[], options = {}) => {
    const error = await readPhotos(files, options).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(PhotoError);
    return (error as PhotoError).code;
  };
  const blank = await drawing();
  expect(await problem(Array<Blob>(7).fill(blank))).toBe('too-many');
  const huge = Object.defineProperty(new Blob(['x']), 'size', { value: 41 * 1024 * 1024 });
  expect(await problem([huge])).toBe('too-large');
  expect(await problem([blank, new Blob(['not a photo'])])).toBe('not-a-photo');
  expect(await problem([blank])).toBe('no-text');
  expect(await problem([blank], { assetsUrl: '/nowhere/' })).toBe('not-loaded');
});

whenAll('never gives a wrong answer without a warning', { timeout: 10 * LONG }, async () => {
  const { total, notes } = await scoreAll(unseen, SHOTS);
  const report = `${JSON.stringify(total)}\n${notes.join('\n')}`;
  expect(total.wrong + total.invented, report).toBe(0);
  expect(total.right / total.boxes, report).toBeGreaterThan(0.8);
  // The page about accuracy gives the results of the first run.
  expect([unseen.length, total.boxes - total.newer]).toEqual([PHOTOS.labels, PHOTOS.boxes]);
});
