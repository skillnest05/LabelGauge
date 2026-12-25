import { createWorker, OEM, PSM, type Line, type Worker } from 'tesseract.js';
import { evenLight } from '../core/photo/light';
import {
  addLines,
  clearLetters,
  slantOf,
  SURE,
  toPhotoLines,
  type PhotoLine,
  type ReadLine,
  type Slant,
} from '../core/photo/lines';
import type { Letters } from '../core/rules/types';
import type { ArtworkPage, Box, TextLine, TextPart } from '../pdf/artwork';
import type { LoadedLabel } from '../pdf/load';
import { readPages, type LabelReading, type MeasuredSuggestions } from '../pdf/read-label';

export const MAX_PHOTOS = 6;
const MAX_BYTES = 40 * 1024 * 1024;
/** The longest side the reader gets. Small print needs it, and more is only slower. */
const LONGEST_SIDE = 3000;
/** Enough to see which way up the photo is and how the lines slope. */
const QUICK_SIDE = 1600;
/** Dots per unit on a photo page. The unit stands in for a millimetre, but is not a real size. */
const DOTS_PER_UNIT = 10;
/** With fewer clear letters than this, the photo may be sideways. */
const FEW_LETTERS = 25;

export type PhotoProblem = 'not-a-photo' | 'too-large' | 'too-many' | 'no-text' | 'not-loaded';

export class PhotoError extends Error {
  override name = 'PhotoError';
  constructor(
    readonly code: PhotoProblem,
    options?: ErrorOptions,
  ) {
    super(`The photos could not be read: ${code}`, options);
  }
}

/** Reads the text in photos of one pack. Everything happens on this device. */
export async function readPhotos(
  files: Blob[],
  { assetsUrl = '/ocr/', onPhoto }: { assetsUrl?: string; onPhoto?: (number: number) => void } = {},
): Promise<LoadedLabel> {
  if (files.length > MAX_PHOTOS) throw new PhotoError('too-many');
  if (files.some((file) => file.size > MAX_BYTES)) throw new PhotoError('too-large');

  const worker = await startReader(assetsUrl);
  const photos: { canvas: HTMLCanvasElement; lines: PhotoLine[] }[] = [];
  const close = () => {
    // Safari keeps the memory of a canvas until its size is zero.
    for (const { canvas } of photos) canvas.width = canvas.height = 0;
  };
  try {
    for (const [i, file] of files.entries()) {
      onPhoto?.(i + 1);
      photos.push(await readPhoto(file, worker));
    }
  } catch (error) {
    close();
    throw error;
  } finally {
    await worker.terminate();
  }
  if (photos.every(({ lines }) => lines.length === 0)) {
    close();
    throw new PhotoError('no-text');
  }

  const pages = photos.map(({ canvas, lines }) => photoPage(canvas, lines));
  const reading = await readPages(pages.map(({ page }) => page));
  const words = new Map(pages.flatMap(({ sources }) => [...sources]));
  return {
    pages: pages.map(({ page }) => page),
    reading: { ...reading, suggestions: markUnsure(reading.suggestions, reading, words) },
    close,
  };
}

async function startReader(assetsUrl: string): Promise<Worker> {
  const base = new URL(assetsUrl, location.href).href;
  try {
    const worker = await createWorker('eng', OEM.LSTM_ONLY, {
      // All files come from our own site.
      workerPath: `${base}worker.min.js`,
      corePath: `${base}tesseract-core-simd-lstm.wasm.js`,
      langPath: base,
      workerBlobURL: false,
      cacheMethod: 'none',
      errorHandler: () => undefined,
    });
    return worker;
  } catch (error) {
    throw new PhotoError('not-loaded', { cause: error });
  }
}

async function readPhoto(file: Blob, worker: Worker) {
  let photo: ImageBitmap;
  try {
    photo = await createImageBitmap(file);
  } catch (error) {
    throw new PhotoError('not-a-photo', { cause: error });
  }
  try {
    const { turns, slant } = await quickLook(photo, worker);
    const canvas = straighten(draw(photo, turns, LONGEST_SIDE), slant);
    // One column keeps long lines whole. The others find short lines, and light letters on a colour.
    let lines = await recognise(worker, canvas, PSM.SINGLE_COLUMN);
    lines = addLines(lines, await recognise(worker, canvas, PSM.SPARSE_TEXT));
    lines = addLines(lines, await recognise(worker, canvas, PSM.SPARSE_TEXT, true));
    return { canvas, lines: toPhotoLines(lines) };
  } finally {
    photo.close();
  }
}

/** Finds out how the photo was held. */
async function quickLook(photo: ImageBitmap, worker: Worker) {
  let best = { turns: 0, letters: -1, slant: { slope: 0, change: 0 } };
  for (const turns of [0, 1, 3, 2]) {
    const canvas = draw(photo, turns, QUICK_SIDE);
    const lines = await recognise(worker, canvas, PSM.SINGLE_COLUMN);
    const letters = clearLetters(lines);
    if (letters > best.letters) {
      const { slope, change } = slantOf(lines, canvas.width / 2);
      const smaller = QUICK_SIDE / LONGEST_SIDE;
      best = { turns, letters, slant: { slope, change: change * smaller } };
    }
    canvas.width = canvas.height = 0;
    if (best.letters >= FEW_LETTERS) break;
  }
  return best;
}

/** Draws the photo at the size to read, after a number of quarter turns to the right. */
function draw(photo: ImageBitmap, turns: number, longestSide: number): HTMLCanvasElement {
  // A small photo is enlarged, because the reader needs letters of about 20 dots.
  const scale = longestSide / Math.max(photo.width, photo.height);
  const [width, height] = [Math.round(photo.width * scale), Math.round(photo.height * scale)];
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = turns % 2 === 0 ? [width, height] : [height, width];
  const context = contextOf(canvas);
  context.imageSmoothingQuality = 'high';
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((turns * Math.PI) / 2);
  context.drawImage(photo, -width / 2, -height / 2, width, height);
  return canvas;
}

/** Makes sloping lines level by moving and stretching narrow strips of the photo up or down. */
function straighten(photo: HTMLCanvasElement, { slope, change }: Slant): HTMLCanvasElement {
  const { width, height } = photo;
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width, height];
  const context = contextOf(canvas);
  const strip = 4;
  for (let x = 0; x < width; x += strip) {
    const across = x + strip / 2 - width / 2;
    const stretch = 1 + change * across;
    const top = (-slope * across) / stretch;
    context.drawImage(photo, x, 0, strip, height, x, top, strip, height / stretch);
  }
  photo.width = photo.height = 0;
  return canvas;
}

function contextOf(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new PhotoError('not-a-photo');
  return context;
}

async function recognise(
  worker: Worker,
  canvas: HTMLCanvasElement,
  mode: PSM,
  isLightOnDark = false,
): Promise<ReadLine[]> {
  const { width, height } = canvas;
  const image = contextOf(canvas).getImageData(0, 0, width, height);
  evenLight(image.data, width, height, isLightOnDark);
  const clean = document.createElement('canvas');
  [clean.width, clean.height] = [width, height];
  contextOf(clean).putImageData(image, 0, 0);
  await worker.setParameters({ tessedit_pageseg_mode: mode });
  const { data } = await worker.recognize(clean, {}, { blocks: true, text: false });
  clean.width = clean.height = 0;
  return (data.blocks ?? []).flatMap((block): Line[] =>
    block.paragraphs.flatMap((paragraph) => paragraph.lines),
  );
}

/** Nobody can tell the real size of a letter from a photo. */
const NOT_MEASURED: Letters = { state: 'unmeasurable', reason: 'photo' };

/** Presents a photo as a page of artwork on which nothing can be measured. */
function photoPage(canvas: HTMLCanvasElement, found: PhotoLine[]) {
  const unit = (dots: number) => dots / DOTS_PER_UNIT;
  const boxOf = (words: PhotoLine['words']): Box => {
    const left = Math.min(...words.map(({ box }) => box[0]));
    const top = Math.min(...words.map(({ box }) => box[1]));
    const right = Math.max(...words.map(({ box }) => box[0] + box[2]));
    const bottom = Math.max(...words.map(({ box }) => box[1] + box[3]));
    return [unit(left), unit(top), unit(right - left), unit(bottom - top)];
  };
  const sources = new Map<TextLine, PhotoLine>();
  for (const line of found) {
    const { text, words, start, length, size } = line;
    sources.set(
      {
        text,
        box: boxOf(words),
        letters: NOT_MEASURED,
        start: [unit(start[0]), unit(start[1])],
        angle: 0,
        lengthMm: unit(length),
        sizeMm: unit(size),
      },
      line,
    );
  }
  const page: ArtworkPage = {
    isPhoto: true,
    widthMm: unit(canvas.width),
    heightMm: unit(canvas.height),
    lines: [...sources.keys()],
    measure(parts) {
      const words = parts.flatMap((part) => wordsIn(part, sources));
      return { letters: NOT_MEASURED, box: words.length > 0 ? boxOf(words) : undefined };
    },
    measureContrast: async () => undefined,
    hasGraphics: async () => false,
    measureShapes: async () => ({ letters: NOT_MEASURED }),
    async draw([x, y, width, height], dotsPerUnit) {
      const drawn = document.createElement('canvas');
      drawn.width = Math.max(1, Math.round(width * dotsPerUnit));
      drawn.height = Math.max(1, Math.round(height * dotsPerUnit));
      const context = contextOf(drawn);
      context.imageSmoothingQuality = 'high';
      const from = [x, y, width, height].map((value) => value * DOTS_PER_UNIT) as Box;
      context.drawImage(canvas, ...from, 0, 0, drawn.width, drawn.height);
      return drawn;
    },
  };
  return { page, sources };
}

function wordsIn({ line, start, end }: TextPart, sources: Map<TextLine, PhotoLine>) {
  const words = sources.get(line)?.words ?? [];
  return words.filter((word) => word.start < end && word.end > start);
}

const HAS_RUPEES = /₹|(?<!\p{L})(?:rs|inr|rupees?)(?!\p{L})/iu;

/** Whether something is missing that would fail the label. It may only have been hard to read. */
function hasGap(field: string, value: object): boolean {
  const { name, address, phone, email, saysInclusiveOfAllTaxes, unitShown, per } = value as Record<
    string,
    unknown
  >;
  switch (field) {
    case 'netQuantity':
      // The reader sometimes misses the last letter of "250 g".
      return unitShown === 'other';
    case 'unitPrice':
      return per === 'other';
    case 'mrp':
      return saysInclusiveOfAllTaxes === false;
    case 'consumerCare':
      return [name, address, phone, email].includes('');
    case 'maker':
    case 'packer':
    case 'importer':
      return /\d/.test(String(name)) || !/\d{3}\s?\d{3}/.test(String(address));
    default:
      return false;
  }
}

/** Asks the user about every detail that has a doubtful word in it, and puts the clear ones first. */
function markUnsure(
  suggestions: MeasuredSuggestions,
  { lines }: LabelReading,
  sources: Map<TextLine, PhotoLine>,
): MeasuredSuggestions {
  const check = (field: string, item: MeasuredSuggestions[keyof MeasuredSuggestions][number]) => {
    const parts = item.parts.flatMap(({ line: index, start, end }): TextPart[] => {
      const line = lines[index]?.line;
      return line ? [{ line, start, end }] : [];
    });
    const isBlurred = parts
      .flatMap((part) => wordsIn(part, sources))
      .some((word) => word.confidence < SURE);
    const text = parts.map(({ line, start, end }) => line.text.slice(start, end)).join(' ');
    // The reader sometimes takes ₹ for a digit, which would make ₹50 look like 250.
    const isPrice = field === 'mrp' || field === 'unitPrice';
    const mayHideRupees = isPrice && !HAS_RUPEES.test(text);
    const isGuess = item.isGuess || isBlurred || mayHideRupees || hasGap(field, item.value);
    return { ...item, isGuess };
  };
  return Object.fromEntries(
    Object.entries(suggestions).map(([field, items]) => [
      field,
      items.map((item) => check(field, item)).sort((a, b) => Number(a.isGuess) - Number(b.isGuess)),
    ]),
  ) as unknown as MeasuredSuggestions;
}
