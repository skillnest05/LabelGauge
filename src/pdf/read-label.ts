import { areaToKeepClear, clearSpaceAround } from '../core/fields/clear-space';
import {
  findDetails,
  otherText,
  type LabelLine,
  type Suggestion,
  type Suggestions,
} from '../core/fields';
import type { Evidence, Letters, NetQuantity } from '../core/rules/types';
import type { Artwork, ArtworkPage, Box, TextLine, TextPart } from './artwork';

/** What was measured where a detail is printed. */
export interface Measured {
  letters: Letters;
  evidence: Evidence;
  contrastRatio?: number;
  clearSpace?: NonNullable<NetQuantity['clearSpace']>;
}

/** A suggestion with its letters measured and its place on the artwork. */
export interface MeasuredSuggestion<T> extends Suggestion<T> {
  letters: Letters;
  evidence: Evidence;
}

export type MeasuredSuggestions = {
  [K in keyof Suggestions]: MeasuredSuggestion<Suggestions[K][number]['value']>[];
};

/** A line of text and the page it is on, from 1. */
export interface PrintedLine {
  page: number;
  line: TextLine;
}

export interface LabelReading {
  pages: { widthMm: number; heightMm: number }[];
  lines: PrintedLine[];
  /** Best first. The user confirms or corrects every one before the label is checked. */
  suggestions: MeasuredSuggestions;
  /** Everything else printed on the label. */
  otherText: string;
}

/** Enough to choose from. More would only slow the check down. */
const MAX_SUGGESTIONS = 3;

export async function openPages(artwork: Artwork): Promise<ArtworkPage[]> {
  const pages: ArtworkPage[] = [];
  for (let number = 1; number <= artwork.pageCount; number++) {
    pages.push(await artwork.readPage(number));
  }
  return pages;
}

/** Reads a whole label: finds its details, measures them and checks the space around the quantity. */
export async function readLabel(artwork: Artwork): Promise<LabelReading> {
  return readPages(await openPages(artwork));
}

export async function readPages(pages: ArtworkPage[]): Promise<LabelReading> {
  const lines = pages.flatMap((page, i) =>
    page.lines.map((line): PrintedLine => ({ page: i + 1, line })),
  );
  const printed = lines.map(({ line, page }): LabelLine => ({ ...line, page }));
  const found = findDetails(printed);

  const measureAll = async <K extends keyof Suggestions>(field: K) => {
    const measured: MeasuredSuggestion<Suggestions[K][number]['value']>[] = [];
    for (const suggestion of found[field].slice(0, MAX_SUGGESTIONS)) {
      const parts = suggestion.parts.map(({ line, start, end }): TextPart => ({
        line: (lines[line] as PrintedLine).line,
        start,
        end,
      }));
      const number = lines[suggestion.parts[0]?.line ?? -1]?.page ?? 0;
      const page = pages[number - 1];
      const result = page && (await measureDetail(field, page, number, parts));
      if (!result) continue;
      const { letters, evidence, ...extra } = result;
      const value = { ...suggestion.value, ...extra };
      measured.push({ ...suggestion, value, letters, evidence });
    }
    return measured;
  };

  // One at a time, because contrast and nearby graphics each need the page drawn again.
  const suggestions = {} as Record<keyof Suggestions, unknown>;
  for (const field of Object.keys(found) as (keyof Suggestions)[]) {
    suggestions[field] = await measureAll(field);
  }
  const best = suggestions as MeasuredSuggestions;
  const used = Object.values(best).flatMap((items) => items[0]?.parts ?? []);
  return {
    pages: pages.map(({ widthMm, heightMm }) => ({ widthMm, heightMm })),
    lines,
    suggestions: best,
    otherText: otherText(printed, used),
  };
}

/** Measures everything the rules need to know about how one detail is printed. */
export async function measureDetail(
  field: string,
  page: ArtworkPage,
  number: number,
  parts: TextPart[],
): Promise<Measured | undefined> {
  const { letters, box } = page.measure(parts);
  if (!box) return undefined;
  const result: Measured = { letters, evidence: { page: number, box } };
  if (page.isPhoto || (field !== 'mrp' && field !== 'netQuantity')) return result;

  const contrastRatio = await page.measureContrast(parts);
  if (contrastRatio !== undefined) result.contrastRatio = contrastRatio;
  if (field === 'mrp') return result;

  const angle = parts[0]?.line.angle ?? 0;
  const clearSpace = clearSpaceAround(box, otherBoxes(page, parts), angle);
  if (!clearSpace) return result;
  result.clearSpace = clearSpace;
  const numeral = letters.state === 'measured' ? letters.digitsMm : undefined;
  if (numeral !== undefined) {
    clearSpace.hasGraphics = await page.hasGraphics(areaToKeepClear(box, numeral, angle));
  }
  return result;
}

/** Measures one level line of text that was turned into shapes. */
export async function measureMarkedShapes(
  field: string,
  page: ArtworkPage,
  number: number,
  area: Box,
  text: string,
): Promise<Measured> {
  const { letters, contrastRatio } = await page.measureShapes(area, text);
  const result: Measured = { letters, evidence: { page: number, box: area } };
  const needsContrast = field === 'mrp' || field === 'netQuantity';
  if (needsContrast && contrastRatio !== undefined) result.contrastRatio = contrastRatio;
  // Clear space is left out: nearby text may also be shapes, which cannot be told from pictures.
  return result;
}

/** Boxes around all text on the page except the given parts. */
function otherBoxes(page: ArtworkPage, parts: TextPart[]): Box[] {
  return page.lines.flatMap((line) => {
    const own = parts.filter((part) => part.line === line);
    if (own.length === 0) return [line.box];
    const start = Math.min(...own.map((part) => part.start));
    const end = Math.max(...own.map((part) => part.end));
    return [
      { line, start: 0, end: start },
      { line, start: end, end: line.text.length },
    ].flatMap((rest) => {
      const hasText = /[^\s:.;|]/u.test(line.text.slice(rest.start, rest.end));
      const { box } = page.measure([rest]);
      return hasText && box ? [box] : [];
    });
  });
}
