import type { UnmeasurableReason } from '../rules/types';
import { IDENTITY, multiply, type Matrix } from './geometry';

/** The drawing steps of one page, as pdf.js lists them. */
export interface DrawingSteps {
  fnArray: ArrayLike<number>;
  argsArray: ArrayLike<unknown>;
}

/** The step numbers this module follows. pdf.js calls them OPS. */
export type StepNumbers = Record<
  | 'save'
  | 'restore'
  | 'transform'
  | 'setGState'
  | 'beginText'
  | 'setCharSpacing'
  | 'setWordSpacing'
  | 'setHScale'
  | 'setLeading'
  | 'setFont'
  | 'setTextRenderingMode'
  | 'setTextRise'
  | 'moveText'
  | 'setLeadingMoveText'
  | 'setTextMatrix'
  | 'nextLine'
  | 'showText'
  | 'beginMarkedContent'
  | 'beginMarkedContentProps'
  | 'endMarkedContent'
  | 'paintFormXObjectBegin'
  | 'paintFormXObjectEnd'
  | 'beginGroup'
  | 'endGroup'
  | 'setLineWidth'
  | 'setFillRGBColor'
  | 'setStrokeRGBColor'
  | 'setFillColorN'
  | 'setStrokeColorN',
  number
>;

export interface FontInfo {
  /** The name written in the PDF, such as "ABCDEF+NotoSans". */
  name: string;
  isEmbedded: boolean;
  /** Letters drawn by small programs instead of outlines (Type 3). */
  isType3: boolean;
  isVertical: boolean;
  /** Letters are numbered by the font, so an unnamed one can look like a random character. */
  isComposite: boolean;
  /** Size of one unit of letter width. */
  widthUnit: number;
}

/** One letter as pdf.js describes it. */
export interface PdfGlyph {
  fontChar: string;
  unicode: string;
  width: number;
  isSpace: boolean;
  /** When false, nothing is drawn, even though the font may offer a placeholder box. */
  isInFont: boolean;
  originalCharCode?: number;
}

export interface PlacedGlyph {
  text: string;
  fontId: string;
  /** Finds the letter's outline. Empty when it has none. */
  fontChar: string;
  /** Places the letter's outline, drawn at size 1, on the page. */
  matrix: Matrix;
  /** Distance to the next letter, at size 1. */
  advance: number;
  /**
   * How much an outline drawn around the letter changes its height and width. An outline in the
   * letter's own colour makes it bigger. One in another colour covers its edge.
   */
  outlineMm: number;
  /** Why this letter must not be measured. */
  reason?: UnmeasurableReason;
}

interface TextState {
  ctm: Matrix;
  textMatrix: Matrix;
  x: number;
  y: number;
  lineX: number;
  lineY: number;
  fontId: string;
  fontSize: number;
  charSpacing: number;
  wordSpacing: number;
  horizontalScale: number;
  leading: number;
  rise: number;
  renderingMode: number;
  opacity: number;
  outlineOpacity: number;
  lineWidth: number;
  colour: string;
  outlineColour: string;
}

const START: Omit<TextState, 'ctm'> = {
  textMatrix: IDENTITY,
  x: 0,
  y: 0,
  lineX: 0,
  lineY: 0,
  fontId: '',
  fontSize: 0,
  charSpacing: 0,
  wordSpacing: 0,
  horizontalScale: 1,
  leading: 0,
  rise: 0,
  renderingMode: 0,
  opacity: 1,
  outlineOpacity: 1,
  lineWidth: 1,
  colour: '#000000',
  outlineColour: '#000000',
};

/** Fonts common in Indian print shops that store Hindi shapes under English letters. */
const LEGACY_HINDI_FONT =
  /kruti|dev\s?lys|chanakya|shusha|shivaji|walkman|kundli|agra\b|aps-?dv|shree-?(?:dev|lipi)|dv-?tt|4c\s?gandhi|bhaskar|amar ujala/i;

const UNPRINTABLE = /[\p{Cc}\p{Cf}\p{Co}\p{Cn}]/gu;

/** The letter a shape stands for, or an empty string when the PDF does not really say. */
function nameOf(glyph: PdfGlyph, font: FontInfo): string {
  if (glyph.isSpace) return ' ';
  // With no name in the PDF, pdf.js falls back to the letter's number in the font.
  return isNumberOnly(glyph, font) ? '' : glyph.unicode.replace(UNPRINTABLE, '');
}

function isNumberOnly({ originalCharCode, unicode }: PdfGlyph, font: FontInfo): boolean {
  return (
    font.isComposite &&
    originalCharCode !== undefined &&
    unicode === String.fromCharCode(originalCharCode)
  );
}

/**
 * Names letters whose number in the font happens to match their name, such as "7" at place 55. This
 * is safe only when the PDF names the font's other letters and none of them is Hindi, because
 * joined Hindi letters are often the ones left without a name.
 */
function nameMatchingLetters(placed: PlacedGlyph[], numberOnly: Map<PlacedGlyph, string>): void {
  const named = new Map<string, string>();
  for (const { fontId, text } of placed) {
    if (text.trim() !== '') named.set(fontId, (named.get(fontId) ?? '') + text);
  }
  for (const [glyph, letter] of numberOnly) {
    const others = named.get(glyph.fontId) ?? '';
    const isTrusted = others !== '' && !/\p{Script=Devanagari}/u.test(others);
    if (isTrusted && /^[!-~]$/.test(letter)) glyph.text = letter;
  }
}

function reasonNotToMeasure(font: FontInfo): UnmeasurableReason | undefined {
  if (font.isType3 || font.isVertical) return 'unknown-letters';
  if (!font.isEmbedded) return 'font-not-embedded';
  return LEGACY_HINDI_FONT.test(font.name) ? 'legacy-hindi-font' : undefined;
}

function outlineOf(state: TextState): number {
  const mode = state.renderingMode & 3;
  const isDrawn = (mode === 1 || mode === 2) && state.outlineOpacity > 0;
  if (!isDrawn) return 0;
  const [a, b, c, d] = state.ctm;
  const width = state.lineWidth * Math.sqrt(Math.abs(a * d - b * c));
  return mode === 1 || state.colour === state.outlineColour ? width : -width;
}

/**
 * Follows the drawing steps of a page and works out where every printed letter lands.
 * Leaves out invisible text and text on hidden layers.
 */
export function placeGlyphs(
  steps: DrawingSteps,
  step: StepNumbers,
  pageMatrix: Matrix,
  fontInfo: (id: string) => FontInfo,
  isLayerVisible: (layer: unknown) => boolean,
): PlacedGlyph[] {
  const placed: PlacedGlyph[] = [];
  const numberOnly = new Map<PlacedGlyph, string>();
  const saved: TextState[] = [];
  const layers: boolean[] = [];
  let state: TextState = { ...START, ctm: pageMatrix };

  const moveText = (x: number, y: number) => {
    state.x = state.lineX += x;
    state.y = state.lineY += y;
  };

  const showText = (glyphs: (PdfGlyph | number)[]) => {
    const font = fontInfo(state.fontId);
    const size = Math.abs(state.fontSize);
    const direction = state.fontSize < 0 ? -1 : 1;
    const xScale = state.horizontalScale * direction;
    const reason = reasonNotToMeasure(font);
    // Mode 3 draws nothing and mode 7 only cuts a mask.
    const isPrinted =
      size > 0 && state.opacity > 0 && (state.renderingMode & 3) !== 3 && !layers.includes(false);
    const outlineMm = outlineOf(state);
    const origin = multiply(state.ctm, state.textMatrix);
    let pen = 0;

    for (const glyph of glyphs) {
      if (typeof glyph === 'number') {
        pen -= (glyph * size) / 1000;
        continue;
      }
      if (isPrinted) {
        const placedGlyph: PlacedGlyph = {
          text: nameOf(glyph, font),
          fontId: state.fontId,
          fontChar: glyph.isInFont ? glyph.fontChar : '',
          matrix: multiply(origin, [
            xScale * size,
            0,
            0,
            direction * size,
            state.x + pen * xScale,
            state.y + state.rise,
          ]),
          advance: glyph.width * font.widthUnit,
          outlineMm,
          ...(reason && { reason }),
        };
        placed.push(placedGlyph);
        if (isNumberOnly(glyph, font)) numberOnly.set(placedGlyph, glyph.unicode);
      }
      const spacing = state.charSpacing + (glyph.isSpace ? state.wordSpacing : 0);
      pen += glyph.width * size * font.widthUnit + spacing * direction;
    }
    state.x += pen * xScale;
  };

  for (let i = 0; i < steps.fnArray.length; i++) {
    const args = (steps.argsArray[i] ?? []) as unknown[];
    const numbers = args as number[];
    const [first, second] = args as [number, number];
    switch (steps.fnArray[i]) {
      case step.save:
      case step.beginGroup:
        saved.push({ ...state });
        break;
      case step.restore:
      case step.endGroup:
      case step.paintFormXObjectEnd:
        state = saved.pop() ?? state;
        break;
      case step.paintFormXObjectBegin:
        saved.push({ ...state });
        if (args[0]) state.ctm = multiply(state.ctm, args[0] as Matrix);
        break;
      case step.transform:
        state.ctm = multiply(state.ctm, numbers as Matrix);
        break;
      case step.setGState:
        for (const [key, value] of args[0] as [string, unknown][]) {
          if (key === 'ca') state.opacity = value as number;
          if (key === 'CA') state.outlineOpacity = value as number;
          if (key === 'LW') state.lineWidth = value as number;
          if (key === 'Font') [state.fontId, state.fontSize] = value as [string, number];
        }
        break;
      case step.setLineWidth:
        state.lineWidth = first;
        break;
      case step.setFillRGBColor:
      case step.setFillColorN:
        state.colour = args.join();
        break;
      case step.setStrokeRGBColor:
      case step.setStrokeColorN:
        state.outlineColour = args.join();
        break;
      case step.beginText:
        Object.assign(state, { textMatrix: IDENTITY, x: 0, y: 0, lineX: 0, lineY: 0 });
        break;
      case step.setTextMatrix:
        // Some versions pass the six numbers as one list.
        state.textMatrix = (
          Array.isArray(args[0]) || ArrayBuffer.isView(args[0])
            ? Array.from(args[0] as ArrayLike<number>)
            : numbers
        ) as Matrix;
        Object.assign(state, { x: 0, y: 0, lineX: 0, lineY: 0 });
        break;
      case step.setCharSpacing:
        state.charSpacing = first;
        break;
      case step.setWordSpacing:
        state.wordSpacing = first;
        break;
      case step.setHScale:
        state.horizontalScale = first / 100;
        break;
      case step.setLeading:
        state.leading = -first;
        break;
      case step.setFont:
        [state.fontId, state.fontSize] = args as [string, number];
        break;
      case step.setTextRenderingMode:
        state.renderingMode = first;
        break;
      case step.setTextRise:
        state.rise = first;
        break;
      case step.moveText:
        moveText(first, second);
        break;
      case step.setLeadingMoveText:
        state.leading = second;
        moveText(first, second);
        break;
      case step.nextLine:
        moveText(0, state.leading);
        break;
      case step.showText:
        showText(args[0] as (PdfGlyph | number)[]);
        break;
      case step.beginMarkedContent:
        layers.push(true);
        break;
      case step.beginMarkedContentProps:
        layers.push(args[0] !== 'OC' || isLayerVisible(args[1]));
        break;
      case step.endMarkedContent:
        layers.pop();
        break;
    }
  }
  nameMatchingLetters(placed, numberOnly);
  return placed;
}

/** Joins letters that follow each other along one baseline into lines of text. */
export function groupIntoLines(glyphs: PlacedGlyph[]): PlacedGlyph[][] {
  const lines: PlacedGlyph[][] = [];
  let previous: PlacedGlyph | undefined;

  for (const glyph of glyphs) {
    const line = lines.at(-1);
    const gap = previous && gapBetween(previous, glyph);
    if (!line || gap === undefined) {
      lines.push([glyph]);
    } else {
      const isWordGap = gap > 0.2 && previous?.text !== ' ' && glyph.text !== ' ';
      if (isWordGap) line.push({ ...glyph, text: ' ', fontChar: '', advance: 0 });
      line.push(glyph);
    }
    previous = glyph;
  }
  return lines;
}

/** Space between two letters in letter heights, or `undefined` if they are on different lines. */
function gapBetween(left: PlacedGlyph, right: PlacedGlyph): number | undefined {
  const [a, b, c, d] = left.matrix;
  const height = Math.hypot(c, d);
  const width = Math.hypot(a, b);
  if (height === 0 || width === 0) return undefined;

  const across = [a / width, b / width] as const;
  const [ra, rb] = right.matrix;
  const rightWidth = Math.hypot(ra, rb) || 1;
  const isSameDirection = (across[0] * ra + across[1] * rb) / rightWidth > 0.9998;

  const dx = right.matrix[4] - left.matrix[4];
  const dy = right.matrix[5] - left.matrix[5];
  const along = (dx * across[0] + dy * across[1] - left.advance * width) / height;
  const offBaseline = Math.abs(dy * across[0] - dx * across[1]) / height;
  return isSameDirection && offBaseline < 0.2 && along > -0.6 && along < 1 ? along : undefined;
}

export interface LinePosition {
  /** Where the baseline starts, in millimetres from the top left of the page. */
  start: [x: number, y: number];
  /** Direction of the text in degrees. 0 reads left to right, 90 reads downwards. */
  angle: number;
  /** Length along the baseline. */
  lengthMm: number;
  /** Font size as printed. */
  sizeMm: number;
}

/** Works out where a line of letters sits. Spaces at either end do not count. */
export function positionOf(glyphs: PlacedGlyph[]): LinePosition {
  const printed = glyphs.filter((glyph) => glyph.text.trim() !== '' || glyph.fontChar !== '');
  const first = (printed.find((glyph) => glyph.text !== ' ') ?? glyphs[0]) as PlacedGlyph;
  const last = printed.findLast((glyph) => glyph.text !== ' ') ?? first;
  const [a, b, c, d, x, y] = first.matrix;
  const [la, lb, , , lx, ly] = last.matrix;
  const endX = lx + la * last.advance;
  const endY = ly + lb * last.advance;
  return {
    start: [x, y],
    angle: (Math.atan2(b, a) * 180) / Math.PI,
    lengthMm: Math.hypot(endX - x, endY - y),
    sizeMm: Math.hypot(c, d),
  };
}
