import type { Field, LabelFacts, LabelFields, Letters, Product } from '../core/rules';

export const EXAMPLE_PACKED_ON = '2026-12-01';

const LETTERS: Letters = {
  state: 'measured',
  digitsMm: 3,
  capitalsMm: 3,
  lowercaseMm: 2.7,
  narrowest: { widthMm: 1.5, heightMm: 3 },
};
const ADDRESS = '14 Residency Road, Bengaluru, Karnataka 560025';

export type FieldValues = {
  [Name in keyof LabelFields]?: LabelFields[Name] extends Field<infer Value> ? Value : never;
};

/** A made-up 500 g pack that passes every check, with some details changed or left out. */
export function exampleLabel(
  changes: FieldValues = {},
  options: {
    letters?: Letters;
    missing?: (keyof LabelFields)[];
    product?: Partial<Product>;
    panel?: LabelFacts['panel'];
    source?: LabelFacts['source'];
    placement?: LabelFacts['placement'];
    stickers?: LabelFacts['stickers'];
  } = {},
): LabelFacts {
  const { letters = LETTERS, missing = [], product, panel } = options;
  const { source = 'artwork', placement = 'together', stickers = null } = options;
  const values: FieldValues = {
    maker: { name: 'Vashmo Home Care Pvt. Ltd.', address: ADDRESS },
    commonName: { text: 'Dishwash powder' },
    netQuantity: {
      kind: 'mass',
      amountMilli: 500_000,
      unitShown: 'g',
      text: 'Net Qty: 500 g',
      clearSpace: { aboveMm: 5, belowMm: 5, leftMm: 8, rightMm: 8 },
      contrastRatio: 12,
    },
    madeOn: { month: 11, year: 2026 },
    mrp: { paise: 12_500, saysInclusiveOfAllTaxes: true, contrastRatio: 12 },
    unitPrice: { paise: 25, per: 'g' },
    consumerCare: {
      name: 'Customer Care',
      address: ADDRESS,
      phone: '1800 000 4567',
      email: 'care@example.com',
    },
    ...changes,
  };
  const names: (keyof LabelFields)[] = [
    'maker',
    'packer',
    'importer',
    'countryOfOrigin',
    'commonName',
    'netQuantity',
    'madeOn',
    'mrp',
    'unitPrice',
    'consumerCare',
    'dimensions',
    'bestBefore',
    'originDot',
  ];
  const fields = Object.fromEntries(
    names.map((name) => [
      name,
      values[name] && !missing.includes(name)
        ? { state: 'present', value: values[name], letters }
        : { state: 'missing' },
    ]),
  ) as unknown as LabelFields;
  return {
    source,
    placement,
    stickers,
    product: {
      category: 'general',
      special: 'none',
      imported: false,
      packedByAnotherCompany: false,
      mayUseWhenPacked: false,
      hasQrForDetails: false,
      sizeMatters: false,
      goesOff: false,
      ...product,
    },
    panel: panel ?? { marking: 'printed', shape: 'box', heightMm: 120, widthMm: 90 },
    fields,
    otherText: '',
    inEnglishOrHindi: true,
  };
}
