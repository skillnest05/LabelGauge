import font from '@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff?url';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PhotoLine, PhotoWord } from '../../src/core/photo/lines';
import { distance, type PhotoScale, type Point } from '../../src/core/photo/scale';
import type { Letters } from '../../src/core/rules/types';
import type { ArtworkPage } from '../../src/pdf/artwork';
import type { LoadedLabel } from '../../src/pdf/load';
import { readPages, type LabelReading } from '../../src/pdf/read-label';
import { lettersOf, photoMeasurer } from '../../src/photo/measure-photo';
import { readPhotos } from '../../src/photo/read-photos';
import { CARD_SIZES, PHOTO_SIZES } from '../../src/site/accuracy';
import { practice, unseen, type Label } from './score';
import { withCard } from './with-card';
import { cornersIn, SHOTS, takePhoto, type Shot } from './take-photo';

const DOTS_PER_UNIT = 10;
const DOTS_PER_MM = 20;
const SIZE = 60;
/** The height of a capital in Noto Sans, as a share of the letter size. */
const CAPITAL = 0.714;

beforeAll(async () => {
  document.fonts.add(await new FontFace('Test', `url(${font})`).load());
});

interface Look {
  ink?: string;
  paper?: string;
  blurPx?: number;
  extra?: (context: OffscreenCanvasRenderingContext2D) => void;
}

/** One line of print, and where a text reader would say its words are. */
function printed(text: string, { ink = '#000', paper = '#fff', blurPx = 0, extra }: Look = {}) {
  const canvas = new OffscreenCanvas(1200, 400);
  const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
  context.fillStyle = paper;
  context.fillRect(0, 0, 1200, 400);
  context.filter = `blur(${blurPx}px)`;
  context.fillStyle = ink;
  context.font = `${SIZE}px Test`;
  context.fillText(text, 200, 220);
  extra?.(context);
  let start = 0;
  const words = text.split(' ').map((word): PhotoWord => {
    const from = 200 + context.measureText(text.slice(0, start)).width;
    const own = context.measureText(word).width;
    const height = SIZE * CAPITAL;
    // The reader is only roughly right, so its boxes are a little off.
    const item: PhotoWord = {
      start,
      end: start + word.length,
      box: [from - 3, 220 - height + 3, own + 5, height],
      confidence: 99,
    };
    start += word.length + 1;
    return item;
  });
  const line = { text, words, start: [200, 220], length: 600, size: 44 } as unknown as PhotoLine;
  return { canvas, line, words };
}

const real: PhotoScale = { kind: 'line', from: [0, 0], to: [0, 400], lengthMm: 400 / DOTS_PER_MM };
const measured = (letters: Letters) => {
  if (letters.state !== 'measured') throw new Error('Nothing was measured');
  return letters;
};
const sizesOf = (text: string, look?: Look, scale: PhotoScale | undefined = real) => {
  const { canvas, line, words } = printed(text, look);
  return lettersOf([photoMeasurer(canvas, scale).letters(line, words)]);
};

describe('one line of print', () => {
  const capitalMm = (SIZE * CAPITAL) / DOTS_PER_MM;

  it.each([
    ['black on white', {}],
    ['white on a colour', { ink: '#fff', paper: '#7a1f3d' }],
    ['a blurred photo', { blurPx: 2 }],
  ])('measures %s', (_, look) => {
    const { digitsMm, capitalsMm, lowercaseMm, errorMm } = measured(sizesOf('Net Qty 500 g', look));
    expect(Math.abs((digitsMm ?? 0) - capitalMm)).toBeLessThan(0.1);
    expect(Math.abs((capitalsMm ?? 0) - capitalMm)).toBeLessThan(0.12);
    expect(lowercaseMm).toBeLessThan(capitalMm);
    expect(errorMm).toBeGreaterThan(0.1);
  });

  it('says so when letters run into each other', () => {
    const extra = (context: OffscreenCanvasRenderingContext2D) =>
      context.fillRect(150, 195, 700, 8);
    expect(sizesOf('Net Qty 500 g', { extra })).toEqual({
      state: 'unmeasurable',
      reason: 'photo-unclear',
    });
  });

  it('does not use large capitals for digits that it could not measure', () => {
    const extra = (context: OffscreenCanvasRenderingContext2D) => {
      const start = 200 + context.measureText('MRP ').width;
      context.fillRect(start, 195, 200, 8);
    };
    expect(sizesOf('MRP 156.00', { extra })).toMatchObject({ reason: 'photo-unclear' });
  });

  it('measures a price whose rupee sign was not read', () => {
    // Any other sign in its place does the same.
    const extra = (context: OffscreenCanvasRenderingContext2D) =>
      context.fillText('R', 198 - context.measureText('R').width, 220);
    const { digitsMm } = measured(sizesOf('156.00', { extra }));
    expect(Math.abs((digitsMm ?? 0) - capitalMm)).toBeLessThan(0.1);
  });

  it('says so when there is nothing to see', () => {
    expect(sizesOf('Net Qty 500 g', { ink: '#fff' })).toMatchObject({ reason: 'photo-unclear' });
  });
});

describe('contrast', () => {
  const contrastOf = (look: Look) => {
    const { canvas, line } = printed('MRP Rs 125', look);
    return photoMeasurer(canvas, undefined).contrast(line) ?? 0;
  };
  it('is high for black on white and low for grey on white', () => {
    expect(contrastOf({})).toBeGreaterThan(15);
    expect(contrastOf({ ink: '#aaa' })).toBeLessThan(3);
    expect(contrastOf({ ink: '#aaa' })).toBeGreaterThan(1.5);
  });
});

describe('clear space', () => {
  const spaceOf = (look: Look) => {
    const { canvas, line, words } = printed('500 g', look);
    return photoMeasurer(canvas, real).clearSpace(line, words, 2.1);
  };
  it('is given when nothing is printed near the quantity', () => {
    const space = spaceOf({});
    expect(space?.aboveMm).toBeGreaterThan(2.1);
    expect(space?.leftMm).toBeGreaterThan(4.2);
  });
  it('is left open when something is printed near it, or the photo ends there', () => {
    expect(spaceOf({ extra: (context) => context.fillRect(120, 180, 20, 40) })).toBeUndefined();
    const { canvas, line, words } = printed('500 g');
    canvas.height = 230;
    expect(photoMeasurer(canvas, real).clearSpace(line, words, 2.1)).toBeUndefined();
  });
  it('is left open when the quantity cannot be seen, or there is no line', () => {
    expect(spaceOf({ ink: '#fff' })).toBeUndefined();
    const { canvas, line } = printed('500 g');
    const empty = { ...line, words: [] };
    expect(photoMeasurer(canvas, real).clearSpace(empty, [], 2.1)).toBeUndefined();
    expect(photoMeasurer(canvas, real).contrast(empty)).toBeUndefined();
  });
});

/** Puts a coloured dot on each corner, so that it can be found again once the photo is made level. */
async function withDots(photo: Blob, corners: Point[]): Promise<Blob> {
  const picture = await createImageBitmap(photo);
  const canvas = new OffscreenCanvas(picture.width, picture.height);
  const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
  context.drawImage(picture, 0, 0);
  context.fillStyle = '#f0f';
  for (const [x, y] of corners) context.fillRect(x - 6, y - 6, 12, 12);
  return canvas.convertToBlob({ type: 'image/png' });
}

/** The middle of each coloured dot, clockwise from the top left, in units of the page. */
async function findDots(page: ArtworkPage): Promise<Point[]> {
  const { widthMm, heightMm } = page;
  const canvas = await page.draw([0, 0, widthMm, heightMm], DOTS_PER_UNIT);
  const context = canvas.getContext('2d') as CanvasRenderingContext2D;
  const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
  const sums = [0, 1, 2, 3].map(() => ({ x: 0, y: 0, dots: 0 }));
  for (let i = 0; i < width * height; i++) {
    if ((data[i * 4] ?? 0) < 200 || (data[i * 4 + 1] ?? 0) > 60 || (data[i * 4 + 2] ?? 0) < 200) {
      continue;
    }
    const [x, y] = [i % width, Math.floor(i / width)];
    const [isRight, isLow] = [x > width / 2, y > height / 2];
    const sum = sums[isLow ? (isRight ? 2 : 3) : isRight ? 1 : 0];
    if (sum) [sum.x, sum.y, sum.dots] = [sum.x + x + 0.5, sum.y + y + 0.5, sum.dots + 1];
  }
  return sums.map(({ x, y, dots }) => [x / dots / DOTS_PER_UNIT, y / dots / DOTS_PER_UNIT]);
}

const isWide = ([a, b, , d]: Point[]) =>
  a !== undefined && b !== undefined && d !== undefined && distance(a, b) > distance(a, d);

/** Compares the letters in a photo with the same letters in the artwork, where sizes are exact. */
async function compare({ pages }: Label, shot: Shot, cardDegrees?: number) {
  const page = (await pages())[0];
  if (!page) throw new Error('The label has no page');
  const { suggestions: exact } = await readPages([page]);
  if (cardDegrees !== undefined) {
    const photo = await readPhotos([await takePhoto(await withCard(page, cardDegrees), shot)]);
    if (!photo.cards?.[0]) throw new Error('The card was not found');
    return differences(exact, photo);
  }
  const photo = await readPhotos([
    await withDots(await takePhoto(page, shot), cornersIn(page, shot)),
  ]);
  const corners = await findDots(photo.pages[0] as ArtworkPage);
  // The reader turns a photo until its text is level, so height and width may change places.
  const sizes = { widthMm: page.widthMm, heightMm: page.heightMm };
  const upright = { kind: 'flat', corners, ...sizes } as PhotoScale;
  const turned = { ...upright, widthMm: sizes.heightMm, heightMm: sizes.widthMm } as PhotoScale;
  const scale = isWide(corners) === page.widthMm > page.heightMm ? upright : turned;
  return differences(exact, photo.measureWith?.([scale]) ?? photo);
}

function differences(exact: LabelReading['suggestions'], { reading, close }: LoadedLabel) {
  const found = (Object.keys(exact) as (keyof typeof exact)[]).flatMap((field) => {
    // The published results are about the required details, which have a least height.
    if (field === 'dimensions' || field === 'bestBefore') return [];
    const [truth, seen] = [exact[field][0]?.letters, reading.suggestions[field][0]?.letters];
    if (truth?.state !== 'measured' || !seen) return [];
    if (seen.state !== 'measured') return [{ errors: [], isOutside: false }];
    const errors = (['digitsMm', 'capitalsMm'] as const).flatMap((kind) => {
      const [a, b] = [truth[kind], seen[kind]];
      return a === undefined || b === undefined ? [] : [{ by: b - a, share: Math.abs(b - a) / a }];
    });
    return [{ errors, isOutside: errors.some(({ by }) => Math.abs(by) > (seen.errorMm ?? 0)) }];
  });
  close();
  return found;
}

it('measures the letters on a photo of a whole label', { timeout: 60_000 }, async () => {
  const found = await compare(practice[0] as Label, SHOTS[0] as Shot);
  expect(found.length).toBeGreaterThan(5);
  expect(found.filter(({ errors }) => errors.length > 0).length).toBeGreaterThan(5);
  expect(found.some(({ isOutside }) => isOutside)).toBe(false);
});

it.each([0, 14, 90, 180])(
  'finds the printed card when it is turned by %i degrees, and measures with it',
  { timeout: 60_000 },
  async (degrees) => {
    const found = await compare(practice[1] as Label, SHOTS[1] as Shot, degrees);
    expect(found.filter(({ errors }) => errors.length > 0).length).toBeGreaterThan(3);
    expect(found.some(({ isOutside }) => isOutside)).toBe(false);
  },
);

/** What a run on several labels comes to, in the words of the published figures. */
function summary(photos: number, found: ReturnType<typeof differences>) {
  const shares = found.flatMap(({ errors }) => errors.map(({ share }) => share));
  return {
    photos,
    details: found.length,
    measured: found.filter(({ errors }) => errors.length > 0).length,
    largestErrorPercent: Math.ceil(Math.max(...shares) * 100),
    outsideMargin: found.filter(({ isOutside }) => isOutside).length,
  };
}

const labels = [...unseen.slice(10), ...practice.slice(10, 20)];
it.runIf(import.meta.env.MODE === 'photos').each([
  ['marked by hand', PHOTO_SIZES, undefined],
  ['with the printed card', CARD_SIZES, [0, 8, 90, -12]],
] as const)(
  'keeps the published accuracy of letter heights: %s',
  // The computers of GitHub sometimes need twice as long as on another day.
  { timeout: 600_000 },
  async (_, published, degrees) => {
    const queue = [...labels.entries()];
    const found: ReturnType<typeof differences> = [];
    await Promise.all(
      [1, 2, 3].map(async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          const [i, label] = next;
          const shot = SHOTS[i % SHOTS.length] as Shot;
          found.push(...(await compare(label, shot, degrees?.[i % degrees.length])));
        }
      }),
    );
    const now = summary(labels.length, found);
    console.info(JSON.stringify(now));
    const { photos, outsideMargin } = published;
    expect(now).toMatchObject({ photos, outsideMargin });
    // Another computer can draw a photo a little differently, and measure one detail more.
    expect(now.measured).toBeGreaterThanOrEqual(published.measured);
    expect(now.largestErrorPercent).toBeLessThanOrEqual(published.largestErrorPercent);
  },
);
