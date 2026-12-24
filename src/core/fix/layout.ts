import type { FieldName } from '../rules/types';
import type { PanelPlan } from './plan';

/** The font's proportions, as parts of the type size. */
export interface PanelFont {
  widthEm(text: string): number;
  /** Height of the shortest lowercase letter, and of the digits. */
  lowercaseEm: number;
  digitEm: number;
}

export interface PanelLine {
  field: FieldName;
  text: string;
  xMm: number;
  baselineMm: number;
}

export interface PanelLayout {
  widthMm: number;
  heightMm: number;
  sizeMm: number;
  lines: PanelLine[];
}

/** Above the legal minimum, so that rounding in print or measuring cannot matter. */
const SPARE_MM = 0.1;
const LINE_HEIGHT = 1.3;
const GAP_BETWEEN_DETAILS = 0.35;
/** How far letters and brackets reach above and below the baseline. */
const REACH_ABOVE = 0.8;
const REACH_BELOW = 0.25;

/** Places the text of a panel. All sizes are in millimetres. */
export function layOutPanel(plan: PanelPlan, font: PanelFont, wantedWidthMm: number): PanelLayout {
  const sizeMm = (plan.minimumLetterMm + SPARE_MM) / font.lowercaseEm;
  const numeral = font.digitEm * sizeMm;
  // Rule 8(1): two numeral heights left and right of the quantity, and one above and below.
  const margin = 2 * numeral + SPARE_MM;
  const clearance = numeral + SPARE_MM;
  const widthOf = (text: string) => font.widthEm(text) * sizeMm;

  const quantity = plan.entries.filter(({ field }) => field === 'netQuantity');
  const cannotSplit = [
    ...quantity.map(({ text }) => text),
    ...plan.entries.flatMap(({ text }) => text.split(' ')),
  ];
  const inner = Math.max(wantedWidthMm - 2 * margin, ...cannotSplit.map(widthOf));

  const lines: PanelLine[] = [];
  let baselineMm = margin + REACH_ABOVE * sizeMm;
  plan.entries.forEach(({ field, text }, i) => {
    if (i > 0) {
      const isNextToQuantity =
        field === 'netQuantity' || plan.entries[i - 1]?.field === 'netQuantity';
      baselineMm += isNextToQuantity
        ? (REACH_BELOW + REACH_ABOVE) * sizeMm + clearance
        : (LINE_HEIGHT + GAP_BETWEEN_DETAILS) * sizeMm;
    }
    const wrapped = wrap(text, (part) => widthOf(part) <= inner + 1e-9);
    wrapped.forEach((part, line) => {
      if (line > 0) baselineMm += LINE_HEIGHT * sizeMm;
      lines.push({ field, text: part, xMm: margin, baselineMm });
    });
  });
  return {
    widthMm: inner + 2 * margin,
    heightMm: baselineMm + REACH_BELOW * sizeMm + margin,
    sizeMm,
    lines,
  };
}

function wrap(text: string, fits: (part: string) => boolean): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const longer = lines.length > 0 ? `${lines.at(-1)} ${word}` : word;
    if (lines.length > 0 && fits(longer)) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}
