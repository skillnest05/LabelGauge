import type {
  FieldName,
  LabelFacts,
  LabelFields,
  NetQuantity,
  Panel,
  Product,
  QuantityKind,
  QuantityUnit,
} from '../core/rules/types';
import type { Measured, MeasuredSuggestions } from '../pdf/read-label';

/** What the user says about the pack. Numbers stay as typed until the check. */
export interface PackAnswers extends Product {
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
    category: 'general',
    special: 'none',
    imported: false,
    packedByAnotherCompany: false,
    mayUseWhenPacked: false,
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

/** Fills the forms with what was found. Guesses are filled in too, but the user must accept them. */
export function answersFrom(suggestions: MeasuredSuggestions): Details {
  const detail = (field: FieldName): Detail => {
    const best = field === 'originDot' ? undefined : suggestions[field][0];
    if (!best || field === 'originDot') {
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

/** A pack in the hand was packed in the month printed on it. The user can still change it. */
export function packedOnFrom({ madeOn }: Details): Partial<PackAnswers> {
  const { month = '', year = '' } = madeOn.values;
  if (madeOn.answer !== 'present') return {};
  return { packedOn: `${year}-${month.padStart(2, '0')}-01` };
}

/** The details that matter for this pack, in the order they are asked. */
export function fieldsToAsk(pack: PackAnswers): FieldName[] {
  const parties: FieldName[] = pack.imported
    ? ['importer', 'countryOfOrigin']
    : pack.packedByAnotherCompany
      ? ['maker', 'packer']
      : ['maker'];
  const hasDot = pack.category === 'cosmetic' && pack.packedOn <= LAST_DOT_DATE;
  return [
    'commonName',
    'netQuantity',
    'mrp',
    'unitPrice',
    'madeOn',
    ...parties,
    'consumerCare',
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

  const panel = panelFrom(pack, number);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(pack.packedOn)) problems.packedOn = 'Choose the packing date.';
  if (Object.keys(problems).length > 0) return { problems };

  const { category, special, imported, packedByAnotherCompany } = pack;
  const { mayUseWhenPacked, hasQrForDetails, inEnglishOrHindi } = pack;
  const product = {
    category,
    special,
    imported,
    packedByAnotherCompany,
    mayUseWhenPacked,
    hasQrForDetails,
  };
  return { facts: { product, panel, fields, otherText, inEnglishOrHindi }, problems };
}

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
