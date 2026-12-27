import type { FieldName, QuantityUnit, Verdict } from '../../core/rules/types';
import type { ArtworkProblem } from '../../pdf/artwork';
import type { PhotoProblem } from '../../photo/read-photos';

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
  dimensions: 'Dimensions',
  bestBefore: 'Best before date',
  originDot: 'Green, red or brown dot',
};

export const FIELD_HINTS: Partial<Record<FieldName, string>> = {
  commonName: 'What the product is, such as “dishwash powder”. Not the brand.',
  madeOn: 'The month and year of packing or import also count.',
  unitPrice: 'The price per gram, millilitre, centimetre or piece.',
  consumerCare: 'Who to contact, with an address, phone number and email.',
  dimensions:
    'The finished size, such as “90 cm × 150 cm”. For sheets, the size of each one. If the pieces differ, the size of each piece.',
  bestBefore: 'With the day, month and year, such as “Best before 12/11/2027”.',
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

/** What was read, in one line. */
export function describeValues(field: FieldName, values: Record<string, string>): string {
  const { amount, unit = '', text, rupees, inclusive, per = '', month, year } = values;
  const unitName = (name: string) => (name === 'other' ? '(no clear unit)' : name);
  switch (field) {
    case 'netQuantity':
      return `${amount} ${unitName(unit)}, printed as “${text}”`;
    case 'mrp':
      return `₹${rupees}, ${inclusive === 'yes' ? 'inclusive of all taxes' : 'without “inclusive of all taxes”'}`;
    case 'unitPrice':
      return `₹${rupees} per ${unitName(per)}`;
    case 'madeOn':
      return `${(month ?? '').padStart(2, '0')}/${year}`;
    default:
      return Object.values(values).filter(Boolean).join(', ');
  }
}

export const ARTWORK_PROBLEMS: Record<ArtworkProblem, string> = {
  'not-a-pdf': 'This file is not a PDF. Export the artwork as a PDF and add it again.',
  password: 'This PDF has a password. Save a copy without one and add it again.',
  'too-large': 'This file is over 25 MB. Export a smaller PDF, for example with fewer layers.',
  'too-many-pages': 'This PDF has more than 10 pages. Export only the pages with the label.',
  'too-slow': 'This PDF took too long to read. Export a simpler copy and add it again.',
  damaged: 'This PDF could not be read. Export it again from your design program.',
};

export const PHOTO_PROBLEMS: Record<PhotoProblem, string> = {
  'not-a-photo': 'One of these files is not a photo we can open. Use JPEG or PNG.',
  'too-large': 'One of these photos is over 40 MB. Use a smaller copy.',
  'too-many': 'You can add up to 6 photos. Remove some and try again.',
  'no-text':
    'We could not find any text. Move closer, hold the phone steady and avoid shine on the pack.',
  'not-read':
    'This device ran out of room while reading. Close other tabs, or read fewer photos at once.',
  'not-loaded': 'The text reader did not load. Check your internet connection and try again.',
};

export const VERDICT_WORDS: Record<Verdict, string> = {
  fail: 'Fail',
  review: 'Needs review',
  pass: 'Pass',
  'not-applicable': 'Does not apply',
};
