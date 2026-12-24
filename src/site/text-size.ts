import { minimumLetterHeightMm, panelAreaMm2, TOLERANCE_MM, type Panel } from '../core/rules';

/**
 * Letter heights as a share of the font size, measured from the regular weight of each font.
 * `digits` is the shortest digit or capital, and `small` is the shortest small letter.
 */
export const FONTS = [
  { name: 'Arial', digits: 0.7065, small: 0.5186 },
  { name: 'Calibri', digits: 0.6318, small: 0.4644 },
  { name: 'Lato', digits: 0.7165, small: 0.5065 },
  { name: 'Noto Sans', digits: 0.714, small: 0.536 },
  { name: 'Times New Roman', digits: 0.6621, small: 0.4473 },
] as const;

const MM_PER_POINT = 25.4 / 72;

/** Font size that is safely above a height, rounded up to a tenth of a point. */
function pointsFor(heightMm: number, share: number): number {
  const points = (heightMm + TOLERANCE_MM + 0.001) / share / MM_PER_POINT;
  return Math.ceil(points * 10) / 10;
}

export function textSizeFor(panel: Panel) {
  const areaMm2 = panelAreaMm2(panel);
  const minimumMm = minimumLetterHeightMm(areaMm2, panel.marking);
  return {
    areaCm2: areaMm2 / 100,
    minimumMm,
    fonts: FONTS.map(({ name, digits, small }) => ({
      name,
      points: pointsFor(minimumMm, digits),
      pointsForSmall: pointsFor(minimumMm, small),
    })),
  };
}
