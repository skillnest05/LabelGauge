import { expectedPrices, fits } from '../core/fields';
import { gaugeSizeOf, isOnCard, scaleFromCard } from '../core/photo/gauge-card';
import { SURE, toPhotoLines, toSidewaysLines, type PhotoLine } from '../core/photo/lines';
import type { PhotoScale, Point } from '../core/photo/scale';
import type { Letters } from '../core/rules/types';
import type { ArtworkPage, Box, TextLine, TextPart } from '../pdf/artwork';
import type { LoadedLabel } from '../pdf/load';
import { readBarcode } from '../inspections/barcode';
import { readPages, type LabelReading, type MeasuredSuggestions } from '../pdf/read-label';
import { clearFirst } from './clear-first';
import type { PhotoCode } from './codes';
import { lettersOf, photoMeasurer } from './measure-photo';
import { drawPhoto, type PhotoText } from './reader';
import type { Reply, Request } from './reader.worker';

export const MAX_PHOTOS = 6;
const MAX_BYTES = 40 * 1024 * 1024;
/** Dots per unit on a photo page. The unit stands in for a millimetre, but is not a real size. */
const DOTS_PER_UNIT = 10;
export type PhotoProblem =
  'not-a-photo' | 'too-large' | 'too-many' | 'no-text' | 'not-loaded' | 'not-read';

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
  {
    assetsUrl = '/reader/',
    onPhoto,
    otherPages = [],
  }: {
    assetsUrl?: string;
    onPhoto?: (number: number) => void;
    /** Read together with the photos, after them. */
    otherPages?: ArtworkPage[];
  } = {},
): Promise<LoadedLabel> {
  if (files.length > MAX_PHOTOS) throw new PhotoError('too-many');
  if (files.some((file) => file.size > MAX_BYTES)) throw new PhotoError('too-large');

  const reader = await startReader(assetsUrl);
  const photos: Awaited<ReturnType<typeof readPhoto>>[] = [];
  const close = () => {
    // Safari keeps the memory of a canvas until its size is zero.
    for (const { canvas } of photos) canvas.width = canvas.height = 0;
  };
  try {
    for (const [i, file] of files.entries()) {
      onPhoto?.(i + 1);
      photos.push(await readPhoto(file, reader));
    }
  } catch (error) {
    close();
    throw error;
  } finally {
    reader.stop();
  }
  if (otherPages.length === 0 && photos.every(({ lines }) => lines.length === 0)) {
    close();
    throw new PhotoError('no-text');
  }

  const drawn = photos.map(({ canvas, lines }) => photoPage(canvas, lines));
  const pages = [...drawn.map(({ page }) => page), ...otherPages];
  const reading = await readPages(pages);
  const words = new Map(drawn.flatMap(({ sources }) => [...sources]));
  const suggestions = markUnsure(reading.suggestions, reading, words);
  const barcode = photos.map((photo) => photo.barcode).find(Boolean);
  const measureWith = (scales: readonly (PhotoScale | undefined)[]): LoadedLabel => ({
    source: 'photo',
    pages,
    reading: { ...reading, suggestions: measureAll(suggestions, reading, words, photos, scales) },
    close,
    measureWith,
    cards,
    ...(barcode && { barcode }),
  });
  const cards = photos.map(({ card }) => card);
  return measureWith(cards);
}

/** Measures every detail on its photo. Real sizes need a scale, but contrast does not. */
function measureAll(
  suggestions: MeasuredSuggestions,
  { lines }: LabelReading,
  sources: Map<TextLine, PhotoLine>,
  photos: { canvas: OffscreenCanvas }[],
  scales: readonly (PhotoScale | undefined)[],
): MeasuredSuggestions {
  const inDots = ([x, y]: Point): Point => [x * DOTS_PER_UNIT, y * DOTS_PER_UNIT];
  const measurers = photos.map(({ canvas }, i) => {
    const scale = scales[i];
    if (!scale) return { isScaled: false, ...photoMeasurer(canvas, undefined) };
    const onPhoto: PhotoScale =
      scale.kind === 'line'
        ? { ...scale, from: inDots(scale.from), to: inDots(scale.to) }
        : { ...scale, corners: scale.corners.map(inDots) as typeof scale.corners };
    return { isScaled: true, ...photoMeasurer(canvas, onPhoto) };
  });
  type Item = MeasuredSuggestions[keyof MeasuredSuggestions][number];
  const measure = (field: string, item: Item) => {
    const parts = item.parts.flatMap(({ line: index, start, end }) => {
      const { page, line } = lines[index] as LabelReading['lines'][number];
      const [source, measurer] = [sources.get(line), measurers[page - 1]];
      const words = wordsIn({ line, start, end }, sources);
      return source && measurer && words.length > 0 ? [{ source, measurer, words }] : [];
    });
    const [first] = parts;
    if (!first) return item;
    // Only level lines can be measured.
    const isLevel = parts.every(({ source }) => !source.way);
    const isScaled = parts.every(({ measurer }) => measurer.isScaled);
    const letters: Letters = !isScaled
      ? NOT_MEASURED
      : isLevel
        ? lettersOf(parts.map(({ source, measurer, words }) => measurer.letters(source, words)))
        : { state: 'unmeasurable', reason: 'photo-unclear' };
    if (!isLevel || (field !== 'mrp' && field !== 'netQuantity')) return { ...item, letters };

    const ratios = parts.flatMap(({ source, measurer }) => measurer.contrast(source) ?? []);
    const numeral = letters.state === 'measured' ? letters.digitsMm : undefined;
    const clearSpace =
      field === 'netQuantity' && numeral !== undefined && parts.length === 1
        ? first.measurer.clearSpace(first.source, first.words, numeral)
        : undefined;
    const value = {
      ...item.value,
      ...(ratios.length > 0 && { contrastRatio: Math.min(...ratios) }),
      ...(clearSpace && { clearSpace }),
    };
    return { ...item, letters, value };
  };
  return Object.fromEntries(
    Object.entries(suggestions).map(([field, items]) => [
      field,
      items.map((item) => measure(field, item)),
    ]),
  ) as unknown as MeasuredSuggestions;
}

interface Reader {
  read(photo: ImageBitmap): Promise<{ text: PhotoText; codes: PhotoCode[] }>;
  stop(): void;
}

/** Starts the text reader next to the page. It answers one request at a time. */
async function startReader(assetsUrl: string): Promise<Reader> {
  const worker = new Worker(new URL('./reader.worker.ts', import.meta.url), { type: 'module' });
  const ask = (request: Request) =>
    new Promise<Reply>((resolve) => {
      worker.onmessage = ({ data }: MessageEvent<Reply>) => resolve(data);
      worker.onerror = ({ message }) => resolve({ error: message });
      worker.postMessage(request);
    });
  const started = await ask({ assetsUrl: new URL(assetsUrl, location.href).href });
  if ('error' in started) {
    worker.terminate();
    throw new PhotoError('not-loaded', { cause: started.error });
  }
  return {
    async read(photo) {
      const reply = await ask({ photo });
      if ('text' in reply) return reply;
      throw new PhotoError('not-read', { cause: reply });
    },
    stop: () => worker.terminate(),
  };
}

async function readPhoto(file: Blob, reader: Reader) {
  let photo: ImageBitmap;
  try {
    photo = await createImageBitmap(file);
  } catch (error) {
    throw new PhotoError('not-a-photo', { cause: error });
  }
  try {
    const { text, codes } = await reader.read(photo);
    const { lines, sideways, ...position } = text;
    const canvas = drawPhoto(photo, position);
    const found = [
      ...toPhotoLines(lines),
      ...toSidewaysLines(sideways.up, 'up', canvas),
      ...toSidewaysLines(sideways.down, 'down', canvas),
    ];
    const [onCard] = codes.flatMap(({ text, corners }) => {
      const mm = gaugeSizeOf(text);
      return mm ? [{ corners, mm }] : [];
    });
    const barcode = codes
      .map((code) => (code.isQr ? undefined : readBarcode(code.text)))
      .find(Boolean);
    if (!onCard) return { canvas, lines: found, barcode, card: undefined };
    const isCard = isOnCard(onCard.corners, onCard.mm);
    const middle = ({ words: [word] }: PhotoLine): Point => {
      const [x, y, width, height] = word?.box ?? [0, 0, 0, 0];
      return [x + width / 2, y + height / 2];
    };
    return {
      canvas,
      lines: found.filter((line) => !isCard(middle(line))),
      barcode,
      card: inUnits(scaleFromCard(onCard.corners, onCard.mm)),
    };
  } finally {
    photo.close();
  }
}

/** From dots on the photo to the units of its page. */
function inUnits(scale: PhotoScale): PhotoScale {
  const unit = ([x, y]: Point): Point => [x / DOTS_PER_UNIT, y / DOTS_PER_UNIT];
  if (scale.kind === 'line') return { ...scale, from: unit(scale.from), to: unit(scale.to) };
  return { ...scale, corners: scale.corners.map(unit) as typeof scale.corners };
}

/** Nobody can tell the real size of a letter from a photo, unless something in it has a known size. */
const NOT_MEASURED: Letters = { state: 'unmeasurable', reason: 'photo' };

/** Presents a photo as a page of artwork on which nothing can be measured. */
function photoPage(canvas: OffscreenCanvas, found: PhotoLine[]) {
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
        angle: line.way === 'up' ? 270 : line.way === 'down' ? 90 : 0,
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
      const context = drawn.getContext('2d') as CanvasRenderingContext2D;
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
  const { mrp, unitPrice, netQuantity } = suggestions;
  /** If the price is the price per unit times the quantity, no digit can be wrong in either. */
  const isConfirmed = (item: object) =>
    mrp.some((price) =>
      unitPrice
        .filter((per) => item === price || item === per)
        .some((per) => fits(price.value.paise, expectedPrices([per], netQuantity))),
    );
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
    const mayHideRupees = isPrice && !HAS_RUPEES.test(text) && !isConfirmed(item);
    const isGuess = item.isGuess || isBlurred || mayHideRupees || hasGap(field, item.value);
    return { ...item, isGuess };
  };
  return Object.fromEntries(
    Object.entries(suggestions).map(([field, items]) => [
      field,
      clearFirst(
        items,
        items.map((item) => check(field, item)),
      ),
    ]),
  ) as unknown as MeasuredSuggestions;
}
