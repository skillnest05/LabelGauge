import type { FieldName, QuantityUnit, Verdict } from '../../core/rules/types';
import type { ArtworkProblem } from '../../pdf/artwork';

export const FIELD_LABELS: Record<FieldName, string> = {
  commonName: 'Product name',
  netQuantity: 'Net quantity',
  mrp: 'MRP',
  unitPrice: 'Unit sale price',
  madeOn: 'Month and year of manufacture',
  maker: 'Manufacturer',
  packer: 'Packer',
  importer: 'Importer',
  countryOfOrigin: 'Country of origin',
  consumerCare: 'Consumer care',
  originDot: 'Green, red or brown dot',
};

export const FIELD_HINTS: Partial<Record<FieldName, string>> = {
  commonName: 'What the product is, such as “dishwash powder”. Not the brand.',
  madeOn: 'The month and year of packing or import also count.',
  unitPrice: 'The price per gram, millilitre, centimetre or piece.',
  consumerCare: 'Who to contact, with an address, phone number and email.',
};

export const UNIT_OPTIONS: [QuantityUnit, string][] = [
  ['g', 'g'],
  ['kg', 'kg'],
  ['ml', 'ml'],
  ['L', 'L'],
  ['cm', 'cm'],
  ['m', 'm'],
  ['piece', 'piece (N, U, pcs)'],
  ['other', 'something else'],
];

export const ARTWORK_PROBLEMS: Record<ArtworkProblem, string> = {
  'not-a-pdf': 'This file is not a PDF. Export the artwork as a PDF and add it again.',
  password: 'This PDF has a password. Save a copy without one and add it again.',
  'too-large': 'This file is over 25 MB. Export a smaller PDF, for example with fewer layers.',
  'too-many-pages': 'This PDF has more than 10 pages. Export only the pages with the label.',
  'too-slow': 'This PDF took too long to read. Export a simpler copy and add it again.',
  damaged: 'This PDF could not be read. Export it again from your design program.',
};

export const VERDICT_WORDS: Record<Verdict, string> = {
  fail: 'Fail',
  review: 'Needs review',
  pass: 'Pass',
  'not-applicable': 'Does not apply',
};
