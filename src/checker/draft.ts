import { isUsable, type PhotoScale, type Point } from '../core/photo/scale';
import { placementFrom, placesOf } from '../core/rules/placement';
import type {
  FieldName,
  HandTyped,
  LabelFacts,
  LabelFields,
  NetQuantity,
  Panel,
  Placement,
  Product,
  QuantityKind,
  QuantityUnit,
  Source,
  Stickers,
} from '../core/rules/types';
import { kindFrom, PRODUCT_KINDS, type ProductKind } from './product-kinds';
import type { LabelReading, Measured, MeasuredSuggestions } from '../pdf/read-label';

/** What the user says about the pack. Numbers stay as typed until the check. */
export interface PackAnswers extends Product {
  source: Source;
  kind: ProductKind;
  placement: Placement | null;
  stickers: Stickers | null;
  shape: Panel['shape'];
  marking: Panel['marking'];
  heightMm: string;
  widthMm: string;
  circumferenceMm: string;
  surfaceCm2: string;
  packedOn: string;
  inEnglishOrHindi: boolean | null;
}

export type Answer = 'present' | 'missing' | 'unknown';

export interface Detail {
  answer: Answer;
  values: Record<string, string>;
  mark: Measured | undefined;
}

export type Details = Record<FieldName, Detail>;
export type Problems = Partial<Record<FieldName | keyof PackAnswers, string>>;

/** The last packing date on which the coloured dot was required on cosmetics. */
const LAST_DOT_DATE = '2026-09-20';

export function emptyPack(today: string): PackAnswers {
  return {
    source: 'artwork',
    placement: null,
    stickers: null,
    ...answersOfKind('other'),
    imported: false,
    packedByAnotherCompany: false,
    hasQrForDetails: false,
    shape: 'box',
    marking: 'printed',
    heightMm: '',
    widthMm: '',
    circumferenceMm: '',
    surfaceCm2: '',
    packedOn: today,
    inEnglishOrHindi: true,
  };
}

/** Everything that choosing a kind of product answers. */
export const answersOfKind = (kind: ProductKind) => ({ kind, ...PRODUCT_KINDS[kind].answers });

/** What the words on a pack say about the product. They are first answers that the user can change. */
export function productFrom(details: Details, { lines }: LabelReading): Partial<PackAnswers> {
  const text = lines.map(({ line }) => line.text).join('\n');
  const kind = kindFrom(details.commonName.values.text ?? '', text);
  const { countryOfOrigin: origin, importer } = details;
  const isFromAbroad = origin.answer === 'present' && !/india/i.test(origin.values.text ?? '');
  const imported = importer.answer === 'present' || isFromAbroad;
  return {
    ...(kind && answersOfKind(kind)),
    imported,
    packedByAnotherCompany: !imported && details.packer.answer === 'present',
  };
}

const BLANK: Record<FieldName, Record<string, string>> = {
  maker: { name: '', address: '' },
  packer: { name: '', address: '' },
  importer: { name: '', address: '' },
  countryOfOrigin: { text: '' },
  commonName: { text: '' },
  netQuantity: { amount: '', unit: 'g', text: '' },
  madeOn: { month: '', year: '' },
  mrp: { rupees: '', inclusive: 'no' },
  unitPrice: { rupees: '', per: 'g' },
  consumerCare: { name: '', address: '', phone: '', email: '' },
  dimensions: { text: '' },
  bestBefore: { text: '' },
  originDot: { colour: 'green', atTop: 'unsure' },
};

const UNITS: Record<QuantityUnit, { kind: QuantityKind; milli: number }> = {
  g: { kind: 'mass', milli: 1e3 },
  kg: { kind: 'mass', milli: 1e6 },
  ml: { kind: 'volume', milli: 1e3 },
  L: { kind: 'volume', milli: 1e6 },
  cm: { kind: 'length', milli: 1e3 },
  m: { kind: 'length', milli: 1e5 },
  piece: { kind: 'count', milli: 1e3 },
  other: { kind: 'count', milli: 1e3 },
};

/** Whether the user answers this one alone, because it is never read from the label. */
export const isHandTyped = (field: FieldName): field is HandTyped => field === 'originDot';

const rupees = (paise: number) => (paise / 100).toFixed(2);

/** Turns one suggestion into the text shown in its form. */
export function valuesFrom(field: keyof MeasuredSuggestions, value: unknown) {
  const item = value as Record<string, never>;
  switch (field) {
    case 'netQuantity': {
      const { amountMilli, unitShown, text } = value as NetQuantity;
      return { amount: String(amountMilli / UNITS[unitShown].milli), unit: unitShown, text };
    }
    case 'mrp':
      return {
        rupees: rupees(item.paise as unknown as number),
        inclusive: item.saysInclusiveOfAllTaxes ? 'yes' : 'no',
      };
    case 'unitPrice':
      return { rupees: rupees(item.paise as unknown as number), per: String(item.per) };
    default:
      return Object.fromEntries(Object.entries(item).map(([key, text]) => [key, String(text)]));
  }
}

export function markFrom(
  suggestion: MeasuredSuggestions[keyof MeasuredSuggestions][number],
): Measured {
  const { letters, evidence, value } = suggestion;
  const contrastRatio = 'contrastRatio' in value ? value.contrastRatio : undefined;
  const clearSpace = 'clearSpace' in value ? value.clearSpace : undefined;
  return {
    letters,
    evidence,
    ...(contrastRatio !== undefined && { contrastRatio }),
    ...(clearSpace && { clearSpace }),
  };
}

/**
 * Fills the forms with what was found. Guesses are filled in too, but the user must accept them. A
 * pack that exists on `today` was not made later, so such a guess is the last date of use.
 */
export function answersFrom(suggestions: MeasuredSuggestions, today = '9999-12-31'): Details {
  const isPossible = ({ isGuess, value }: MeasuredSuggestions['madeOn'][number]) =>
    !isGuess || `${value.year}-${String(value.month).padStart(2, '0')}` <= today.slice(0, 7);
  const possible = { ...suggestions, madeOn: suggestions.madeOn.filter(isPossible) };
  const detail = (field: FieldName): Detail => {
    const best = isHandTyped(field) ? undefined : possible[field][0];
    if (!best || isHandTyped(field)) {
      return { answer: 'unknown', values: { ...BLANK[field] }, mark: undefined };
    }
    return {
      answer: best.isGuess ? 'unknown' : 'present',
      values: valuesFrom(field, best.value),
      mark: markFrom(best),
    };
  };
  return Object.fromEntries(
    (Object.keys(BLANK) as FieldName[]).map((field) => [field, detail(field)]),
  ) as Details;
}

/** Where the details that every pack needs were found. */
const placed = ({ suggestions }: LabelReading) =>
  (Object.keys(suggestions) as (keyof MeasuredSuggestions)[]).flatMap((field) => {
    const best = suggestions[field][0];
    const isForSome = field === 'dimensions' || field === 'bestBefore';
    return best && !isForSome ? [{ field, evidence: best.evidence, isGuess: best.isGuess }] : [];
  });

/** Works out where the details are on the pack, if the artwork shows it clearly. */
export function placementOf(reading: LabelReading): Placement | null {
  return placementFrom(
    placed(reading).filter(({ isGuess }) => !isGuess),
    reading.pages,
  );
}

/** What photos show of the places of the details. The user still has to say whether it is right. */
export interface PlacementSeen {
  /** The answer that fits, if there is one. */
  placement: Placement | null;
  /** Details that stand near each other, in the largest group first. */
  places: FieldName[][];
}

export function placementSeen(reading: LabelReading): PlacementSeen | undefined {
  const found = placed(reading);
  const places = placesOf(found, reading.pages);
  if (places.flat().length < 3) return undefined;
  return {
    placement: placementFrom(found, reading.pages),
    places: places
      .map((place) => place.map(({ field }) => field))
      .sort((a, b) => b.length - a.length),
  };
}

/** Puts new measurements next to the answers. What the user typed or chose stays. */
export function remeasured(details: Details, suggestions: MeasuredSuggestions): Details {
  return Object.fromEntries(
    (Object.entries(details) as [FieldName, Detail][]).map(([field, detail]) => {
      const { mark } = detail;
      if (isHandTyped(field) || !mark) return [field, detail];
      const same = suggestions[field].find(({ evidence }) => evidence === mark.evidence);
      return [field, same ? { ...detail, mark: markFrom(same) } : detail];
    }),
  ) as Details;
}

/** What the user is marking on one photo. Lengths stay as typed. */
export interface ScaleDraft {
  kind: PhotoScale['kind'];
  /** Four corners, clockwise from the top left, or the two ends of a length. */
  points: Point[];
  widthMm: string;
  heightMm: string;
  lengthMm: string;
  /** Found by itself, from the printed card in the photo. */
  isCard?: true;
}

/** The printed card in a photo, ready to use. Its size can still be corrected. */
export function scaleOfCard(card: PhotoScale | undefined): ScaleDraft | undefined {
  if (card?.kind !== 'flat') return undefined;
  const { corners, widthMm, heightMm } = card;
  const sizes = { widthMm: String(widthMm), heightMm: String(heightMm), lengthMm: '' };
  return { kind: 'flat', points: corners, ...sizes, isCard: true };
}

export function newScale(
  kind: ScaleDraft['kind'],
  photo: { widthMm: number; heightMm: number },
  pack: PackAnswers,
): ScaleDraft {
  const at = (x: number, y: number): Point => [x * photo.widthMm, y * photo.heightMm];
  const isBox = pack.shape === 'box';
  return {
    kind,
    points:
      kind === 'flat'
        ? [at(0.15, 0.15), at(0.85, 0.15), at(0.85, 0.85), at(0.15, 0.85)]
        : [at(0.5, 0.15), at(0.5, 0.85)],
    widthMm: isBox ? pack.widthMm : '',
    heightMm: isBox ? pack.heightMm : '',
    lengthMm: isBox ? '' : pack.heightMm,
  };
}

/** The marks as a scale, or `undefined` while a size is missing or the corners are crossed. */
export function scaleFrom(draft: ScaleDraft): PhotoScale | undefined {
  const [a, b, c, d] = draft.points as [Point, Point, Point, Point];
  const scale: PhotoScale =
    draft.kind === 'flat'
      ? {
          kind: 'flat',
          corners: [a, b, c, d],
          widthMm: toNumber(draft.widthMm) ?? 0,
          heightMm: toNumber(draft.heightMm) ?? 0,
        }
      : { kind: 'line', from: a, to: b, lengthMm: toNumber(draft.lengthMm) ?? 0 };
  return isUsable(scale) ? scale : undefined;
}

/**
 * A pack in the hand was packed in the month printed on it. Without a clear month, or with one that
 * has not come yet, today counts.
 */
export function withPackingDate(pack: PackAnswers, { madeOn }: Details): PackAnswers {
  const { month = '', year = '' } = madeOn.values;
  const isMonth = /^(?:0?[1-9]|1[0-2])$/.test(month.trim()) && /^20\d\d$/.test(year.trim());
  if (pack.source !== 'photo' || madeOn.answer !== 'present' || !isMonth) return pack;
  const printed = `${year.trim()}-${month.trim().padStart(2, '0')}-01`;
  return printed < pack.packedOn ? { ...pack, packedOn: printed } : pack;
}

/** The details that matter for this pack, in the order they are asked. */
export function fieldsToAsk(pack: PackAnswers): FieldName[] {
  const parties: FieldName[] = pack.imported
    ? ['importer', 'countryOfOrigin']
    : pack.packedByAnotherCompany
      ? ['maker', 'packer']
      : ['maker'];
  // Rule 6(10) leaves the date and the contact details to the pack.
  const some: FieldName[] = [
    ...(pack.sizeMatters ? (['dimensions'] as const) : []),
    ...(pack.goesOff && pack.category === 'general' ? (['bestBefore'] as const) : []),
  ];
  if (pack.source === 'listing') {
    return ['commonName', 'netQuantity', 'mrp', 'unitPrice', ...parties, ...some];
  }
  const hasDot = pack.category === 'cosmetic' && pack.packedOn <= LAST_DOT_DATE;
  return [
    'commonName',
    'netQuantity',
    'mrp',
    'unitPrice',
    'madeOn',
    ...parties,
    'consumerCare',
    ...some,
    ...(hasDot ? (['originDot'] as const) : []),
  ];
}

/** A number above zero as people type it, such as "1,299.50". */
function toNumber(text: string | undefined): number | undefined {
  const plain = (text ?? '').trim().replace(/,(?=\d)/g, '');
  const number = /^\d+(\.\d+)?$/.test(plain) ? Number(plain) : 0;
  return number > 0 ? number : undefined;
}

const NEEDS_NUMBER = 'Enter a number above zero.';

/**
 * Everything printed that is not one of the answers. A detail that this pack does not need, such as
 * "Made in China" on a pack that is not called imported, may still contradict the others.
 */
export function otherWords({ lines, otherText, suggestions }: LabelReading, pack: PackAnswers) {
  const asked = fieldsToAsk(pack);
  const unasked = (Object.keys(suggestions) as (keyof MeasuredSuggestions)[])
    .filter((field) => !asked.includes(field))
    .flatMap((field) => suggestions[field][0]?.parts ?? [])
    .map(({ line, start, end }) => lines[line]?.line.text.slice(start, end) ?? '');
  return [otherText, ...unasked].filter(Boolean).join('\n');
}

/** Builds the facts for the rules, or says which answers need fixing first. */
export function factsFrom(
  pack: PackAnswers,
  details: Details,
  otherText: string,
): { facts?: LabelFacts; problems: Problems } {
  const problems: Problems = {};
  const number = (key: FieldName | keyof PackAnswers, text: string | undefined) => {
    const value = toNumber(text);
    if (value === undefined) problems[key] ??= NEEDS_NUMBER;
    return value ?? 0;
  };

  const read: { [K in FieldName]: (values: Record<string, string>, mark?: Measured) => unknown } = {
    maker: pick('name', 'address'),
    packer: pick('name', 'address'),
    importer: pick('name', 'address'),
    countryOfOrigin: pick('text'),
    commonName: pick('text'),
    dimensions: pick('text'),
    bestBefore: pick('text'),
    consumerCare: pick('name', 'address', 'phone', 'email'),
    netQuantity: ({ amount, unit, text }, mark) => {
      const { kind, milli } = UNITS[unit as QuantityUnit];
      return {
        kind,
        amountMilli: Math.round(number('netQuantity', amount) * milli),
        unitShown: unit,
        text: text ?? '',
        ...(mark?.contrastRatio !== undefined && { contrastRatio: mark.contrastRatio }),
        ...(mark?.clearSpace && { clearSpace: mark.clearSpace }),
      };
    },
    madeOn: ({ month, year }) => ({
      month: number('madeOn', month),
      year: number('madeOn', year),
    }),
    mrp: ({ rupees: price, inclusive }, mark) => ({
      paise: Math.round(number('mrp', price) * 100),
      saysInclusiveOfAllTaxes: inclusive === 'yes',
      ...(mark?.contrastRatio !== undefined && { contrastRatio: mark.contrastRatio }),
    }),
    unitPrice: ({ rupees: price, per }) => ({
      paise: Math.round(number('unitPrice', price) * 100),
      per,
    }),
    originDot: ({ colour, atTop }) => ({
      colour,
      atTopOfPanel: atTop === 'unsure' ? null : atTop === 'yes',
    }),
  };

  const asked = fieldsToAsk(pack);
  const field = (name: FieldName) => {
    if (!asked.includes(name)) return { state: 'missing' };
    const { answer, values, mark } = details[name];
    if (answer !== 'present') return { state: answer };
    const value = read[name](values, mark);
    return {
      state: 'present',
      value,
      ...(mark && { letters: mark.letters, evidence: mark.evidence }),
    };
  };
  const fields = Object.fromEntries(
    (Object.keys(BLANK) as FieldName[]).map((name) => [name, field(name)]),
  ) as unknown as LabelFields;

  const isListing = pack.source === 'listing';
  const panel = isListing || isPanelUnknown(pack) ? null : panelFrom(pack, number);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(pack.packedOn)) problems.packedOn = 'Choose the packing date.';
  if (Object.keys(problems).length > 0) return { problems };

  const { source, category, special, imported, packedByAnotherCompany } = pack;
  const { mayUseWhenPacked, inEnglishOrHindi } = pack;
  const product = {
    category,
    special,
    imported,
    packedByAnotherCompany,
    mayUseWhenPacked,
    // A code on the pack does not help somebody who reads the listing.
    hasQrForDetails: pack.hasQrForDetails && !isListing,
    sizeMatters: pack.sizeMatters,
    goesOff: category === 'general' ? pack.goesOff : null,
  };
  const placement = isListing ? null : pack.placement;
  const stickers = source === 'photo' ? pack.stickers : null;
  return {
    facts: { source, product, panel, placement, stickers, fields, otherText, inEnglishOrHindi },
    problems,
  };
}

/** An inspector often has no ruler. The letters of a photo then need another look. */
export const isPanelUnknown = ({ source, shape, ...sizes }: PackAnswers) =>
  source === 'photo' &&
  {
    box: [sizes.heightMm, sizes.widthMm],
    cylinder: [sizes.heightMm, sizes.circumferenceMm],
    other: [sizes.surfaceCm2],
  }[shape].every((size) => size.trim() === '');

function panelFrom(
  { shape, marking, heightMm, widthMm, circumferenceMm, surfaceCm2 }: PackAnswers,
  number: (key: keyof PackAnswers, text: string) => number,
): Panel {
  switch (shape) {
    case 'box':
      return {
        marking,
        shape,
        heightMm: number('heightMm', heightMm),
        widthMm: number('widthMm', widthMm),
      };
    case 'cylinder':
      return {
        marking,
        shape,
        heightMm: number('heightMm', heightMm),
        circumferenceMm: number('circumferenceMm', circumferenceMm),
      };
    case 'other':
      return { marking, shape, totalSurfaceMm2: number('surfaceCm2', surfaceCm2) * 100 };
  }
}

function pick(...keys: string[]) {
  return (values: Record<string, string>) =>
    Object.fromEntries(keys.map((key) => [key, (values[key] ?? '').trim()]));
}
