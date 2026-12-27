import { mappingOf, type PhotoScale, type Point } from './scale';

export type Corners = [Point, Point, Point, Point];

/**
 * The printed card that gives a photo its real sizes. All of it is in millimetres. It is drawn by
 * scripts/make-gauge-card.mjs, and `square` is the QR code without its white edge.
 */
export const GAUGE_CARD = { widthMm: 85.6, heightMm: 54, square: { x: 6, y: 6, mm: 30 } };

/** What the code on the card says. A phone that scans it opens the page about the card. */
const ON_CARD = /^https:\/\/[^/\s]+\/gauge-card#(\d{2})mm$/;

/** The side of the printed square in millimetres, or `undefined` for any other QR code. */
export function gaugeSizeOf(text: string): number | undefined {
  const mm = Number(ON_CARD.exec(text)?.[1]);
  return mm > 0 ? mm : undefined;
}

/**
 * The size that the card gives. The card may be held at any angle, so the square is turned until it
 * is level with the photo, which is level with the print.
 */
export function scaleFromCard(corners: Corners, mm: number): PhotoScale {
  const card = mappingOf({ kind: 'flat', corners, widthMm: mm, heightMm: mm });
  const centre: Point = [mm / 2, mm / 2];
  const [x, y] = card.toPhoto(centre);
  const [right, down] = card.toMm([x + 1, y]);
  const angle = Math.atan2(down - centre[1], right - centre[0]);
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const corner = (across: number, below: number) =>
    card.toPhoto([
      centre[0] + (across * cos - below * sin) * centre[0],
      centre[1] + (across * sin + below * cos) * centre[1],
    ]);
  return {
    kind: 'flat',
    corners: [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)],
    widthMm: mm,
    heightMm: mm,
  };
}

/** Whether a place on the photo is on the card, so that its own print is not taken for the pack's. */
export function isOnCard(corners: Corners, mm: number): (place: Point) => boolean {
  const card = mappingOf({ kind: 'flat', corners, widthMm: mm, heightMm: mm });
  const { widthMm, heightMm, square } = GAUGE_CARD;
  return (place) => {
    const [x, y] = card.toMm(place).map((value, i) => value + (i === 0 ? square.x : square.y)) as [
      number,
      number,
    ];
    return x > 0 && y > 0 && x < widthMm && y < heightMm;
  };
}
