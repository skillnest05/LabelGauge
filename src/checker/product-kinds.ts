import type { Product } from '../core/rules/types';

export type ProductKind =
  | 'food'
  | 'soap'
  | 'cosmetic'
  | 'cleaner'
  | 'sized'
  | 'electronic'
  | 'incense'
  | 'camphor'
  | 'tobacco'
  | 'pan-masala'
  | 'other'
  | 'unsupported';

type Answers = Pick<
  Product,
  'category' | 'special' | 'mayUseWhenPacked' | 'sizeMatters' | 'goesOff'
>;

const GENERAL: Answers = {
  category: 'general',
  special: 'none',
  mayUseWhenPacked: false,
  sizeMatters: false,
  goesOff: false,
};

/**
 * What the kind of product says by itself. `null` stays a question, because products of that kind
 * differ.
 */
export const PRODUCT_KINDS: Record<ProductKind, { label: string; answers: Answers }> = {
  food: { label: 'Food or drink', answers: { ...GENERAL, category: 'food', goesOff: null } },
  soap: {
    label: 'Soap, lotion or cream',
    answers: { ...GENERAL, category: 'cosmetic', mayUseWhenPacked: true, goesOff: null },
  },
  cosmetic: {
    label: 'Shampoo, toothpaste, other cosmetics or toiletries',
    answers: { ...GENERAL, category: 'cosmetic', goesOff: null },
  },
  cleaner: { label: 'Detergent, cleaner or other household chemical', answers: GENERAL },
  sized: {
    label: 'Towels, sheets, foil, tissues, bags, boxes or cups',
    answers: { ...GENERAL, sizeMatters: true },
  },
  electronic: {
    label: 'Electronics',
    answers: { ...GENERAL, category: 'electronic', sizeMatters: null, goesOff: null },
  },
  incense: { label: 'Incense sticks', answers: { ...GENERAL, special: 'incense-sticks' } },
  camphor: { label: 'Camphor', answers: { ...GENERAL, mayUseWhenPacked: true } },
  tobacco: { label: 'Tobacco', answers: { ...GENERAL, special: 'tobacco', goesOff: null } },
  'pan-masala': {
    label: 'Pan masala',
    answers: { ...GENERAL, category: 'food', special: 'pan-masala', goesOff: null },
  },
  other: { label: 'Something else', answers: { ...GENERAL, sizeMatters: null, goesOff: null } },
  unsupported: {
    label: 'Medicine, medical device or alcohol',
    answers: { ...GENERAL, category: 'unsupported', sizeMatters: null, goesOff: null },
  },
};

/** Words that settle the kind wherever they stand on a pack. */
const ANYWHERE: [ProductKind, RegExp][] = [
  ['pan-masala', /\bpan masala\b/i],
  ['tobacco', /\b(?:tobacco|cigarettes?|beedi|bidi)\b/i],
  ['food', /\bfssai\b|\bnutrition(?:al)? (?:information|facts|value)/i],
];
/** Words that only settle it in the name of the product. "Soap free" on a cleaner says nothing. */
const IN_NAME: [ProductKind, RegExp][] = [
  ['incense', /\b(?:agarbatti|incense|dhoop)\b/i],
  ['camphor', /\b(?:camphor|kapoor)\b/i],
  [
    'cleaner',
    /\b(?:detergent|dish ?wash\w*|cleaner|cleaning|phenyle?|bleach|disinfectant|fabric (?:conditioner|softener)|drain|descaler)\b/i,
  ],
  [
    'cosmetic',
    /\b(?:shampoo|conditioner|tooth ?paste|face ?wash|body ?wash|deodorant|perfume|hair (?:oil|colou?r|dye)|talc|lipstick|kajal|sunscreen|serum|shaving|nail polish|mouth ?wash)\b/i,
  ],
  ['soap', /\b(?:soap|lotion|cream|moisturi[sz]er)\b/i],
  [
    'sized',
    /\b(?:towels?|bed ?sheets?|napkins?|tissues?|foil|cling ?(?:film|wrap)|(?:garbage|bin|carry) bags?|containers?|paper cups?|tarpaulin)\b/i,
  ],
  [
    'electronic',
    /\b(?:charger|adapt[oe]r|led (?:bulb|lamp)|earphones?|headphones?|earbuds|power ?bank|usb cable|speaker)\b/i,
  ],
];

/** The kind of product, as far as the words on it say. It is a first answer that the user can change. */
export function kindFrom(name: string, allText: string): ProductKind | undefined {
  const find = (text: string, kinds: [ProductKind, RegExp][]) =>
    kinds.find(([, words]) => words.test(text))?.[0];
  return find(allText, ANYWHERE) ?? find(name, IN_NAME);
}
