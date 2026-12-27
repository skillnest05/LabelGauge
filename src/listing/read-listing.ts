import type { Letters } from '../core/rules/types';
import type { ArtworkPage, TextLine } from '../pdf/artwork';
import type { LoadedLabel } from '../pdf/load';
import { readPages, type LabelReading, type MeasuredSuggestions } from '../pdf/read-label';
import { listingLines } from './lines';

const NOT_MEASURED: Letters = { state: 'unmeasurable' };

/** A line takes this much room on the page that stands for the text. */
const LINE_HEIGHT = 4;
const LETTER_WIDTH = 2;

/** Presents pasted text as a page with one line under another, so the same finder can read it. */
function textPage(text: string): ArtworkPage {
  const lines = listingLines(text).flatMap((line, i): TextLine[] => {
    if (line === '') return [];
    const [y, width] = [i * LINE_HEIGHT * 1.4, line.length * LETTER_WIDTH];
    return [
      {
        text: line,
        box: [0, y, width, LINE_HEIGHT],
        letters: NOT_MEASURED,
        start: [0, y + LINE_HEIGHT],
        angle: 0,
        lengthMm: width,
        sizeMm: LINE_HEIGHT,
      },
    ];
  });
  return {
    isPhoto: true,
    isText: true,
    widthMm: Math.max(1, ...lines.map(({ lengthMm }) => lengthMm)),
    heightMm: Math.max(1, ...lines.map(({ start }) => start[1])),
    lines,
    measure: ([part]) => ({ letters: NOT_MEASURED, box: part?.line.box }),
    measureContrast: async () => undefined,
    hasGraphics: async () => false,
    measureShapes: async () => ({ letters: NOT_MEASURED }),
    draw: async () => document.createElement('canvas'),
  };
}

/**
 * A detail that a page gives in two ways may belong to another product, so the user has to choose.
 * The first line of the page is its name for the product.
 */
function doubted(reading: LabelReading): LabelReading {
  const suggestions = Object.fromEntries(
    Object.entries(reading.suggestions).map(([field, found]) => [
      field,
      found.length > 1 ? found.map((one) => ({ ...one, isGuess: true })) : found,
    ]),
  ) as unknown as MeasuredSuggestions;
  const [first] = reading.lines;
  if (first) {
    const { page, line } = first;
    const title: MeasuredSuggestions['commonName'][number] = {
      value: { text: line.text },
      parts: [{ line: 0, start: 0, end: line.text.length }],
      isGuess: true,
      evidence: { page, box: line.box },
      letters: NOT_MEASURED,
    };
    suggestions.commonName = [title, ...suggestions.commonName];
  }
  return { ...reading, suggestions };
}

/** Reads an online listing from its text, from screenshots, or from both. Nothing leaves the device. */
export async function readListing(
  text: string,
  screenshots: Blob[],
  {
    isWholePage = false,
    ...options
  }: {
    assetsUrl?: string;
    onPhoto?: (number: number) => void;
    /** The text is a page as a shop shows it, with its name first and other products around it. */
    isWholePage?: boolean;
  } = {},
): Promise<LoadedLabel> {
  const textPages = text.trim() === '' ? [] : [textPage(text)];
  if (screenshots.length === 0) {
    const found = await readPages(textPages);
    const reading = isWholePage ? doubted(found) : found;
    return { source: 'listing', pages: textPages, reading, close: () => undefined };
  }
  const { readPhotos } = await import('../photo/read-photos');
  const { pages, reading, close } = await readPhotos(screenshots, {
    ...options,
    otherPages: textPages,
  });
  return { source: 'listing', pages, reading: isWholePage ? doubted(reading) : reading, close };
}
