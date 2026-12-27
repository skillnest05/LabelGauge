import {
  AnnotationMode,
  getDocument,
  GlobalWorkerOptions,
  OPS,
  type PDFDocumentProxy,
  type PDFPageProxy,
} from 'pdfjs-dist';
import { alongBaseline, join, multiply, type Bounds, type Matrix } from '../core/measure/geometry';
import { lettersFrom, type MeasuredGlyph } from '../core/measure/letters';
import { outlineBounds } from '../core/measure/outline';
import {
  colourAt,
  hasOtherInk,
  lettersFromPixels,
  lowestContrast,
  luminance,
} from '../core/measure/pixels';
import {
  groupIntoLines,
  positionOf,
  placeGlyphs,
  type FontInfo,
  type LinePosition,
  type PlacedGlyph,
} from '../core/measure/text-runs';
import type { Letters } from '../core/rules/types';

GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

export const MAX_BYTES = 25 * 1024 * 1024;
export const MAX_PAGES = 10;
const MM_PER_POINT = 25.4 / 72;
/** Keeps a single canvas under about 32 MB. */
const MAX_PIXELS = 8_000_000;

export type ArtworkProblem =
  'not-a-pdf' | 'password' | 'too-large' | 'too-many-pages' | 'too-slow' | 'damaged';

export class ArtworkError extends Error {
  override name = 'ArtworkError';
  constructor(
    readonly code: ArtworkProblem,
    options?: ErrorOptions,
  ) {
    super(`The artwork could not be read: ${code}`, options);
  }
}

/** [x, y, width, height] in millimetres from the top left of the page. */
export type Box = [number, number, number, number];

export interface TextLine extends LinePosition {
  /** Shows � for a letter that the PDF draws but does not name. */
  text: string;
  box: Box;
  letters: Letters;
}

/** Part of a line: the letters from `start` up to but not including `end`. */
export interface TextPart {
  line: TextLine;
  start: number;
  end: number;
}

export interface ArtworkPage {
  /** A photo of a pack. Its sizes are not real millimetres, so nothing on it can be measured. */
  isPhoto?: true;
  /** Text that was pasted. There is nothing to draw. */
  isText?: true;
  widthMm: number;
  heightMm: number;
  lines: TextLine[];
  /** Measures some text as one detail, such as a caption and its value. */
  measure(parts: TextPart[]): { letters: Letters; box: Box | undefined };
  /** The lowest contrast between the letters and what is around them, such as 4.5. */
  measureContrast(text: TextLine | TextPart[]): Promise<number | undefined>;
  /** Whether anything other than text and one plain colour is drawn inside an area. */
  hasGraphics(area: Box): Promise<boolean>;
  /** Draws part of the page. Very large requests are drawn at a lower resolution. */
  draw(area: Box, pixelsPerMm: number): Promise<HTMLCanvasElement>;
  /** Measures one line of text that was turned into shapes. The user marks it and types it. */
  measureShapes(
    area: Box,
    text: string,
  ): Promise<{ letters: Letters; contrastRatio?: number | undefined }>;
}

export interface Artwork {
  pageCount: number;
  readPage(number: number): Promise<ArtworkPage>;
  close(): Promise<void>;
}

/** Opens a PDF. It is read on this device and never sent anywhere. */
export async function openArtwork(
  data: Uint8Array,
  { timeLimitMs = 20_000, assetsUrl = '' } = {},
): Promise<Artwork> {
  if (data.length > MAX_BYTES) throw new ArtworkError('too-large');
  if (data.length === 0) throw new ArtworkError('not-a-pdf');

  const task = getDocument({
    // pdf.js takes over the data it is given, so it gets a copy.
    data: data.slice(),
    // Gives letter outlines, and keeps them after drawing.
    disableFontFace: true,
    fontExtraProperties: true,
    useSystemFonts: false,
    // Extra files for some scanned images, colour profiles and Asian fonts.
    ...(assetsUrl && {
      wasmUrl: `${assetsUrl}wasm/`,
      iccUrl: `${assetsUrl}iccs/`,
      cMapUrl: `${assetsUrl}cmaps/`,
      standardFontDataUrl: `${assetsUrl}standard_fonts/`,
    }),
    verbosity: 0,
  });
  const stop = () => task.destroy();

  try {
    const pdf = await withTimeLimit(task.promise, timeLimitMs);
    if (pdf.numPages > MAX_PAGES) throw new ArtworkError('too-many-pages');
    return {
      pageCount: pdf.numPages,
      close: stop,
      async readPage(number) {
        try {
          return await withTimeLimit(readPage(pdf, number), timeLimitMs);
        } catch (error) {
          const problem = asArtworkError(error);
          if (problem.code === 'too-slow') await stop();
          throw problem;
        }
      },
    };
  } catch (error) {
    await stop();
    throw asArtworkError(error);
  }
}

function asArtworkError(error: unknown): ArtworkError {
  if (error instanceof ArtworkError) return error;
  const name = error instanceof Error ? error.name : '';
  const code =
    name === 'PasswordException'
      ? 'password'
      : name === 'InvalidPDFException'
        ? 'not-a-pdf'
        : 'damaged';
  return new ArtworkError(code, { cause: error });
}

async function withTimeLimit<T>(work: Promise<T>, limitMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ArtworkError('too-slow')), limitMs);
  });
  try {
    return await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer);
  }
}

/** What pdf.js keeps about a font. It has no public type for this. */
interface PdfFont {
  name?: string;
  loadedName?: string;
  missingFile?: boolean;
  isType3Font?: boolean;
  vertical?: boolean;
  composite?: boolean;
  fontMatrix?: number[];
}

async function readPage(pdf: PDFDocumentProxy, number: number): Promise<ArtworkPage> {
  const page = await pdf.getPage(number);
  // At this scale, one unit on the page is one millimetre.
  const view = page.getViewport({ scale: MM_PER_POINT });
  const [steps, layers] = await Promise.all([
    page.getOperatorList({ annotationMode: AnnotationMode.DISABLE }),
    pdf.getOptionalContentConfig(),
  ]);

  const fonts = new Map<string, { info: FontInfo; loadedName: string }>();
  for (let i = 0; i < steps.fnArray.length; i++) {
    for (const id of fontIdsIn(steps.fnArray[i], steps.argsArray[i])) {
      if (!fonts.has(id)) fonts.set(id, await loadFont(page, id));
    }
  }
  const fontOf = (id: string) => {
    const font = fonts.get(id);
    if (!font) throw new Error('Text is drawn before a font is chosen');
    return font;
  };

  const placed = placeGlyphs(
    steps,
    OPS,
    view.transform as Matrix,
    (id) => fontOf(id).info,
    (layer) => layers.isVisible(layer),
  );
  const outlineOf = ({ fontId, fontChar }: PlacedGlyph): ArrayLike<number> => {
    const id = `${fontOf(fontId).loadedName}_path_${fontChar}`;
    if (fontChar === '' || !page.commonObjs.has(id)) return [];
    return (page.commonObjs.get(id) as { path?: ArrayLike<number> } | null)?.path ?? [];
  };

  const glyphsOf = new WeakMap<TextLine, PlacedGlyph[]>();
  const lines = groupIntoLines(placed).flatMap((glyphs) => {
    const line = readLine(glyphs, outlineOf);
    if (!line || !isOnPage(line.box, view)) return [];
    glyphsOf.set(line, glyphs);
    return [line];
  });
  const glyphsIn = (parts: TextPart[]) =>
    parts.flatMap(({ line, start, end }) => glyphsBetween(glyphsOf.get(line) ?? [], start, end));

  return {
    widthMm: view.width,
    heightMm: view.height,
    lines,
    measure(parts) {
      const { measured, box } = measureGlyphs(glyphsIn(parts), outlineOf);
      return { letters: lettersFrom(measured), box };
    },
    measureContrast(text) {
      const glyphs = Array.isArray(text) ? glyphsIn(text) : (glyphsOf.get(text) ?? []);
      return measureContrast(page, glyphs, outlineOf);
    },
    async hasGraphics(area) {
      const inside = clipToPage(area, view);
      if (!inside) return false;
      const { pixels, pixelsPerMm } = await drawArea(page, inside, 300 / 25.4);
      const text = lines.map(({ box: [x, y, width, height] }): Box => [
        (x - inside[0]) * pixelsPerMm,
        (y - inside[1]) * pixelsPerMm,
        width * pixelsPerMm,
        height * pixelsPerMm,
      ]);
      return hasOtherInk(pixels, text);
    },
    async draw(area, pixelsPerMm) {
      return (await drawArea(page, area, pixelsPerMm)).canvas;
    },
    async measureShapes(area, text) {
      // 2400 dpi for small areas, less for large ones.
      const { pixels, pixelsPerMm } = await drawArea(page, area, 2400 / 25.4);
      return lettersFromPixels(pixels, text, 1 / pixelsPerMm);
    },
  };
}

function fontIdsIn(step: number | undefined, args: unknown): string[] {
  if (step === OPS.setFont) return [(args as [string])[0]];
  if (step !== OPS.setGState) return [];
  return (args as [[string, unknown][]])[0]
    .filter(([key]) => key === 'Font')
    .map(([, value]) => (value as [string])[0]);
}

async function loadFont(page: PDFPageProxy, id: string) {
  const font = await new Promise<PdfFont>((resolve) => page.commonObjs.get(id, resolve));
  const info: FontInfo = {
    name: font.name ?? '',
    isEmbedded: !font.missingFile,
    isType3: font.isType3Font ?? false,
    isVertical: font.vertical ?? false,
    isComposite: font.composite ?? false,
    widthUnit: font.fontMatrix?.[0] ?? 0.001,
  };
  return { info, loadedName: font.loadedName ?? '' };
}

/** The letters of a line between two positions in its text, which has no space at either end. */
function glyphsBetween(glyphs: PlacedGlyph[], start: number, end: number): PlacedGlyph[] {
  const whole = textOf(glyphs);
  let position = whole.trimStart().length - whole.length;
  return glyphs.filter((glyph) => {
    const from = position;
    position += shownText(glyph).length;
    return position > from && from < end && position > start;
  });
}

const shownText = ({ text, fontChar }: PlacedGlyph) =>
  text === '' && fontChar !== '' ? '\uFFFD' : text;
const textOf = (glyphs: PlacedGlyph[]) => glyphs.map(shownText).join('');

function clipToPage([x, y, width, height]: Box, page: { width: number; height: number }) {
  const [left, top] = [Math.max(0, x), Math.max(0, y)];
  const right = Math.min(page.width, x + width);
  const bottom = Math.min(page.height, y + height);
  const box: Box = [left, top, right - left, bottom - top];
  return right > left && bottom > top ? box : undefined;
}

function measureGlyphs(
  glyphs: PlacedGlyph[],
  outlineOf: (glyph: PlacedGlyph) => ArrayLike<number>,
): { measured: MeasuredGlyph[]; box: Box | undefined } {
  const boxes: Bounds[] = [];
  const measured = glyphs.map((glyph): MeasuredGlyph => {
    const { text, matrix, reason, outlineMm } = glyph;
    const outline = outlineOf(glyph);
    const place = outlineBounds(outline, matrix);
    const level = outlineBounds(outline, multiply(alongBaseline(matrix), matrix));
    // Without an outline, a letter's own width and height still show where it is.
    if (place) boxes.push(widen(place, Math.max(0, outlineMm / 2)));
    else if (text.trim() !== '') boxes.push(cornersOf(glyph));
    if (reason || !level) return { text, ...(reason && { reason }) };
    return {
      text,
      size: {
        heightMm: Math.max(0, level.maxY - level.minY + outlineMm),
        widthMm: Math.max(0, level.maxX - level.minX + outlineMm),
      },
    };
  });

  const all = join(boxes);
  const box: Box | undefined = all && [
    all.minX,
    all.minY,
    all.maxX - all.minX,
    all.maxY - all.minY,
  ];
  return { measured, box };
}

function readLine(
  glyphs: PlacedGlyph[],
  outlineOf: (glyph: PlacedGlyph) => ArrayLike<number>,
): TextLine | undefined {
  const { measured, box } = measureGlyphs(glyphs, outlineOf);
  // Some fonts give the space an outline. A line of spaces is still nothing.
  const isBlank = measured.every((glyph) => (glyph.text === '' ? !glyph.size : !glyph.text.trim()));
  if (!box || isBlank) return undefined;
  return {
    text: textOf(glyphs).trim(),
    box,
    letters: lettersFrom(measured),
    ...positionOf(glyphs),
  };
}

function widen({ minX, maxX, minY, maxY }: Bounds, by: number): Bounds {
  return { minX: minX - by, maxX: maxX + by, minY: minY - by, maxY: maxY + by };
}

function cornersOf({ matrix: [a, b, c, d, e, f], advance }: PlacedGlyph): Bounds {
  const xs = [e, e + a * advance, e + c, e + a * advance + c];
  const ys = [f, f + b * advance, f + d, f + b * advance + d];
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}

function isOnPage([x, y, width, height]: Box, page: { width: number; height: number }): boolean {
  return x < page.width && y < page.height && x + width > 0 && y + height > 0;
}

function newCanvas(width: number, height: number) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('This browser cannot draw the artwork');
  return { canvas, context };
}

/** Draws part of the page as it would print. */
async function drawArea(page: PDFPageProxy, [x, y, width, height]: Box, wantedPixelsPerMm: number) {
  const pixelsPerMm = Math.min(wantedPixelsPerMm, Math.sqrt(MAX_PIXELS / (width * height)));
  const { canvas, context } = newCanvas(
    Math.max(1, Math.round(width * pixelsPerMm)),
    Math.max(1, Math.round(height * pixelsPerMm)),
  );
  await page.render({
    canvas,
    viewport: page.getViewport({
      scale: MM_PER_POINT * pixelsPerMm,
      offsetX: -x * pixelsPerMm,
      offsetY: -y * pixelsPerMm,
    }),
    annotationMode: AnnotationMode.DISABLE,
    background: 'white',
  }).promise;
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  return { canvas, pixels, pixelsPerMm };
}

async function measureContrast(
  page: PDFPageProxy,
  glyphs: PlacedGlyph[],
  outlineOf: (glyph: PlacedGlyph) => ArrayLike<number>,
): Promise<number | undefined> {
  const letters = glyphs.flatMap((glyph) => {
    const outline = outlineOf(glyph);
    const box = outlineBounds(outline, glyph.matrix);
    return box ? [{ glyph, outline, box }] : [];
  });
  const whole = join(letters.map((letter) => letter.box));
  if (!whole) return undefined;

  const { glyph } = letters[0] ?? {};
  const letterMm = glyph ? Math.hypot(glyph.matrix[2], glyph.matrix[3]) : 0;
  const margin = letterMm * 0.2;
  const area: Box = [
    whole.minX - margin,
    whole.minY - margin,
    whole.maxX - whole.minX + 2 * margin,
    whole.maxY - whole.minY + 2 * margin,
  ];
  // About 150 pixels per letter, so that thin strokes are several pixels wide.
  const { pixels, pixelsPerMm } = await drawArea(page, area, 150 / letterMm);

  const toPixels: Matrix = [
    pixelsPerMm,
    0,
    0,
    pixelsPerMm,
    -area[0] * pixelsPerMm,
    -area[1] * pixelsPerMm,
  ];
  const { context: mask } = newCanvas(pixels.width, pixels.height);
  const shapes = letters.map((letter) => {
    const path = new Path2D();
    path.addPath(pathFrom(letter.outline), new DOMMatrix(multiply(toPixels, letter.glyph.matrix)));
    const { text, outlineMm } = letter.glyph;
    return { path, text, outline: outlineMm * pixelsPerMm };
  });
  const opacityOf = (draw: () => void) => {
    mask.clearRect(0, 0, pixels.width, pixels.height);
    draw();
    return mask.getImageData(0, 0, pixels.width, pixels.height).data;
  };

  // Pixels next to an edge are a blend of both colours, so they count for neither side.
  const everyLetter = opacityOf(() => {
    for (const { path, outline } of shapes) {
      mask.lineWidth = 3 + Math.max(0, outline);
      mask.fill(path);
      mask.stroke(path);
    }
  });
  // Every shape is masked above, but only named letters are judged: not dots, commas or signs.
  const judged = shapes.filter(({ text }) => /[\p{L}\p{N}]/u.test(text));
  const ratios = judged.map(({ path, outline }) => {
    const inside = opacityOf(() => {
      mask.fill(path);
      if (outline >= 0) return;
      // An outline in another colour covers the edge of the letter.
      mask.globalCompositeOperation = 'destination-out';
      mask.lineWidth = 1 - outline;
      mask.stroke(path);
      mask.globalCompositeOperation = 'source-over';
    });
    const near = opacityOf(() => {
      mask.lineWidth = margin * pixelsPerMm + Math.max(0, outline);
      mask.stroke(path);
    });
    const ink: number[] = [];
    const around: number[] = [];
    for (let i = 0; i < pixels.width * pixels.height; i++) {
      if (inside[i * 4 + 3] === 255) ink.push(luminance(colourAt(pixels, i)));
      else if (near[i * 4 + 3] === 255 && everyLetter[i * 4 + 3] === 0) {
        around.push(luminance(colourAt(pixels, i)));
      }
    }
    return lowestContrast(ink, around);
  });
  const known = ratios.filter((ratio) => ratio !== undefined);
  return known.length > 0 && known.length === ratios.length ? Math.min(...known) : undefined;
}

function pathFrom(outline: ArrayLike<number>): Path2D {
  const path = new Path2D();
  const at = (index: number) => outline[index] as number;
  for (let i = 0; i < outline.length;) {
    switch (outline[i++]) {
      case 0:
        path.moveTo(at(i++), at(i++));
        break;
      case 1:
        path.lineTo(at(i++), at(i++));
        break;
      case 2:
        path.bezierCurveTo(at(i++), at(i++), at(i++), at(i++), at(i++), at(i++));
        break;
      case 3:
        path.quadraticCurveTo(at(i++), at(i++), at(i++), at(i++));
        break;
      default:
        path.closePath();
    }
  }
  return path;
}
