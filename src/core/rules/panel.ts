import type { LabelFacts, Panel } from './types';

/** The height the letters need, or 0 when the size of the panel is not known. */
export function requiredLetterMm({ panel }: Pick<LabelFacts, 'panel'>): number {
  return panel ? minimumLetterHeightMm(panelAreaMm2(panel), panel.marking) : 0;
}

/** Area of the main panel under rule 7(4). */
export function panelAreaMm2(panel: Panel): number {
  switch (panel.shape) {
    case 'box':
      return panel.heightMm * panel.widthMm;
    case 'cylinder':
      return (panel.heightMm * panel.circumferenceMm * 4) / 10;
    case 'other':
      return (panel.totalSurfaceMm2 * 4) / 10;
  }
}

/** Rule 7(2), Table I. The last row has no upper limit. */
const TABLE_I = [
  { upToMm2: 5_000, printed: 1, moulded: 2 },
  { upToMm2: 10_000, printed: 1.5, moulded: 3 },
  { upToMm2: 50_000, printed: 2.5, moulded: 4 },
  { upToMm2: 250_000, printed: 4, moulded: 6 },
] as const;
const LARGEST_PANELS_MM = 6;

/** What any panel needs at least, and what is enough for every panel. For when its size is not known. */
export const ANY_PANEL_MM = { least: TABLE_I[0].printed, most: LARGEST_PANELS_MM };

export function minimumLetterHeightMm(areaMm2: number, marking: Panel['marking']): number {
  return TABLE_I.find((row) => areaMm2 <= row.upToMm2)?.[marking] ?? LARGEST_PANELS_MM;
}
