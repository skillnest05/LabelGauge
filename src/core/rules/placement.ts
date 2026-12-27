import type { Evidence, FieldName, Placement, Rule } from './types';

const V1_START = '2024-01-01';

/**
 * Rule 8(1) puts every declaration on the principal display panel. Rule 2(h) says how: all together
 * in one place, or the pre-printed ones in one place and the ones printed later in another.
 */
export const placementRules: Rule[] = [
  {
    id: 'LG-18',
    title: 'Details kept together',
    clause: 'Rule 8(1) and 2(h)',
    effectiveFrom: V1_START,
    check({ placement }) {
      switch (placement) {
        case 'together':
          return [{ verdict: 'pass', message: 'The required details are together in one place.' }];
        case 'printed-later-apart':
          return [
            {
              verdict: 'pass',
              message:
                'The pre-printed details are in one place, and those printed later are together in another.',
            },
          ];
        case 'spread':
          return [
            {
              verdict: 'fail',
              message:
                'The required details are spread over the pack. Put them together in one place.',
            },
          ];
        case null:
          return [
            {
              verdict: 'review',
              message: 'Confirm that the required details are together in one place on the pack.',
            },
          ];
      }
    },
  },
];

/** Details that are often stamped on when the pack is filled. */
const PRINTED_LATER = new Set<FieldName>(['mrp', 'unitPrice', 'madeOn']);
/** Details closer than this share of the page belong to one place. */
const CLOSE = 0.1;

interface Placed {
  field: FieldName;
  evidence: Evidence;
}
type Pages = readonly { widthMm: number; heightMm: number }[];

/**
 * Puts the details that stand near each other together. The product name is left out: it is often
 * large on the front and repeated beside the other details.
 */
export function placesOf(found: readonly Placed[], pages: Pages): Placed[][] {
  const isClose = (a: Evidence, b: Evidence) => {
    const page = pages[a.page - 1];
    if (a.page !== b.page || !page) return false;
    const reach = CLOSE * Math.max(page.widthMm, page.heightMm);
    const gap = (axis: 0 | 1) =>
      Math.max(a.box[axis], b.box[axis]) -
      Math.min(a.box[axis] + a.box[axis === 0 ? 2 : 3], b.box[axis] + b.box[axis === 0 ? 2 : 3]);
    return gap(0) < reach && gap(1) < reach;
  };
  const places: Placed[][] = [];
  for (const detail of found) {
    if (detail.field === 'commonName' || detail.field === 'originDot') continue;
    const near = places.filter((place) =>
      place.some(({ evidence }) => isClose(evidence, detail.evidence)),
    );
    for (const place of near) places.splice(places.indexOf(place), 1);
    places.push([...near.flat(), detail]);
  }
  return places;
}

/**
 * Works out from the artwork where the details are. It never says that they are spread out, because
 * the finder may have picked the wrong copy of a detail.
 */
export function placementFrom(found: readonly Placed[], pages: Pages): Placement | null {
  const places = placesOf(found, pages);
  if (places.flat().length < 3) return null;
  if (places.length === 1) return 'together';
  const isLater = (place: Placed[]) => place.every(({ field }) => PRINTED_LATER.has(field));
  return places.length === 2 && places.some(isLater) ? 'printed-later-apart' : null;
}
