import type { Letters } from '../core/rules/types';
import type { ArtworkPage, TextLine } from '../pdf/artwork';
import type { LoadedLabel } from '../pdf/load';
import { readPages } from '../pdf/read-label';

export const MAX_LISTING_TEXT = 20_000;

/** Shopping sites put invisible direction marks around the colon in "Manufacturer : Name". */
const INVISIBLE = /[\u00ad\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g;
const NOT_MEASURED: Letters = { state: 'unmeasurable' };

/** A line takes this much room on the page that stands for the text. */
const LINE_HEIGHT = 4;
const LETTER_WIDTH = 2;

/** The lines of a pasted listing. Copied table cells come apart with tabs, which become a colon. */
export function listingLines(text: string): string[] {
  return text
    .slice(0, MAX_LISTING_TEXT)
    .replace(INVISIBLE, '')
    .split(/\r\n|\r|\n/)
    .map((line) =>
      line
        .replace(/^\s*[•●▪‣·*]\s*/, '')
        .replace(/\s*:?\s*\t+\s*:?\s*/, ': ')
        .replace(/\s+/g, ' ')
        .replace(/ : /, ': ')
        .replace(/^: |: $/g, '')
        .trim(),
    );
}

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

/** Reads an online listing from its text, from screenshots, or from both. Nothing leaves the device. */
export async function readListing(
  text: string,
  screenshots: Blob[],
  options: { assetsUrl?: string; onPhoto?: (number: number) => void } = {},
): Promise<LoadedLabel> {
  const textPages = text.trim() === '' ? [] : [textPage(text)];
  if (screenshots.length === 0) {
    const reading = await readPages(textPages);
    return { source: 'listing', pages: textPages, reading, close: () => undefined };
  }
  const { readPhotos } = await import('../photo/read-photos');
  const { pages, reading, close } = await readPhotos(screenshots, {
    ...options,
    otherPages: textPages,
  });
  return { source: 'listing', pages, reading, close };
}
