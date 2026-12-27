export type Verdict = 'pass' | 'fail' | 'review' | 'not-applicable';

/** A place on the artwork: page number (from 1) and [x, y, width, height] in millimetres. */
export interface Evidence {
  page: number;
  box: [number, number, number, number];
}

/** Letter sizes measured on the artwork. A group is left out when the text has no such letters. */
export type Letters =
  | {
      state: 'measured';
      /** Height of the shortest digit, capital and lowercase letter. */
      digitsMm?: number;
      capitalsMm?: number;
      lowercaseMm?: number;
      /** Scripts without capitals, such as Devanagari. */
      otherScriptsMm?: number;
      /**
       * The narrowest digit or capital for its height. Leaves out 1, i, I and l, which the rule
       * exempts, and j, which has the same shape as i.
       */
      narrowest?: LetterSize;
      /** The same for lowercase letters and scripts without capitals. */
      narrowestOther?: LetterSize;
      /** How far off the sizes may be. Left out for a PDF, where they are close to exact. */
      errorMm?: number;
    }
  | { state: 'unmeasurable'; reason?: UnmeasurableReason };

export interface LetterSize {
  widthMm: number;
  heightMm: number;
}

export type UnmeasurableReason =
  /** The PDF only names the font, so the printer's copy may have other sizes. */
  | 'font-not-embedded'
  /** An old Hindi font that stores Hindi shapes under English letters. */
  | 'legacy-hindi-font'
  /** The PDF does not say which letters some shapes stand for. */
  | 'unknown-letters'
  /** The text has no letters or digits. */
  | 'no-letters'
  /** It was read from a photo on which no real size was marked. */
  | 'photo'
  /** It is too blurred, small or crowded in the photo to tell its letters apart. */
  | 'photo-unclear';

/**
 * One detail on the label.
 * `missing` means the user confirmed it is not there. `unknown` means nobody has confirmed either way.
 */
export type Field<T> =
  | { state: 'present'; value: T; letters?: Letters; evidence?: Evidence }
  | { state: 'missing' }
  | { state: 'unknown' };

export interface Party {
  name: string;
  address: string;
}

export type QuantityKind = 'mass' | 'volume' | 'length' | 'count';
export type QuantityUnit = 'g' | 'kg' | 'ml' | 'L' | 'cm' | 'm' | 'piece' | 'other';

export interface NetQuantity {
  kind: QuantityKind;
  /** Thousandths of a gram, millilitre, centimetre or piece. 500 g is 500000. */
  amountMilli: number;
  unitShown: QuantityUnit;
  /** The words exactly as printed, such as "Net Wt. 500 g". */
  text: string;
  /** Blank distance on each side, in mm. `null` means blank up to the panel edge. */
  clearSpace?: {
    aboveMm: number | null;
    belowMm: number | null;
    leftMm: number | null;
    rightMm: number | null;
    /** A picture, line or colour change is inside the space. The rule bans only printed information. */
    hasGraphics?: boolean;
  };
  contrastRatio?: number;
}

export interface Mrp {
  paise: number;
  saysInclusiveOfAllTaxes: boolean;
  contrastRatio?: number;
}

export interface UnitPrice {
  paise: number;
  /** `other` covers anything else printed, such as "per 100 g". */
  per: QuantityUnit;
}

export interface ConsumerCare {
  name: string;
  address: string;
  phone: string;
  email: string;
}

export interface OriginDot {
  colour: 'green' | 'red' | 'brown' | 'other';
  /** Whether it sits at the top of the main panel. `null` when not confirmed. */
  atTopOfPanel: boolean | null;
}

export interface LabelFields {
  maker: Field<Party>;
  packer: Field<Party>;
  importer: Field<Party>;
  countryOfOrigin: Field<{ text: string }>;
  commonName: Field<{ text: string }>;
  netQuantity: Field<NetQuantity>;
  madeOn: Field<{ month: number; year: number }>;
  mrp: Field<Mrp>;
  unitPrice: Field<UnitPrice>;
  consumerCare: Field<ConsumerCare>;
  /** The size of the product itself, in the words on the pack. */
  dimensions: Field<{ text: string }>;
  /** The best before or use by date, in the words on the pack. */
  bestBefore: Field<{ text: string }>;
  originDot: Field<OriginDot>;
}

export type FieldName = keyof LabelFields;
/** The coloured dot is not text, so it is never read from the label. */
export type HandTyped = 'originDot';

/** `cosmetic` covers soap, shampoo, toothpaste, other cosmetics and toiletries. */
export type ProductCategory = 'general' | 'food' | 'cosmetic' | 'electronic' | 'unsupported';

export interface Product {
  category: ProductCategory;
  special: 'none' | 'tobacco' | 'pan-masala' | 'incense-sticks';
  imported: boolean;
  /** True when a different company packs the product. */
  packedByAnotherCompany: boolean;
  /** Listed in the Third Schedule: soaps, lotions, creams (not milk cream) and camphor. */
  mayUseWhenPacked: boolean;
  /** Electronic products only: the pack tells buyers to scan a QR code for the remaining details. */
  hasQrForDetails: boolean;
  /** Whether buyers need its size, as for towels, foil and boxes. `null` if not confirmed. */
  sizeMatters: boolean | null;
  /** General goods only: whether it can become unfit to eat, drink or chew. `null` if not confirmed. */
  goesOff: boolean | null;
}

export type Panel = { marking: 'printed' | 'moulded' } & (
  | { shape: 'box'; heightMm: number; widthMm: number }
  | { shape: 'cylinder'; heightMm: number; circumferenceMm: number }
  | { shape: 'other'; totalSurfaceMm2: number }
);

/** What was checked. On a listing, only what a shopping site has to show counts. */
export type Source = 'artwork' | 'photo' | 'listing';

/** Where the required details are on the pack. */
export type Placement = 'together' | 'printed-later-apart' | 'spread';

/** What was changed on a finished pack. */
export type Stickers = 'none' | 'lowers-mrp' | 'changes-details';

export interface LabelFacts {
  source: Source;
  product: Product;
  /** `null` for a listing, which has none, and for photos of a pack that nobody measured. */
  panel: Panel | null;
  /** `null` if not confirmed. */
  placement: Placement | null;
  /** `null` if not confirmed, and for artwork and listings, which have none. */
  stickers: Stickers | null;
  fields: LabelFields;
  /** All other text found on the pack. */
  otherText: string;
  /** Whether the required details appear in English, or Hindi in Devanagari. `null` if not confirmed. */
  inEnglishOrHindi: boolean | null;
}

export type RuleId = `LG-${string}`;

export interface Finding {
  ruleId: RuleId;
  clause: string;
  verdict: Verdict;
  message: string;
  field?: FieldName;
  expected?: string;
  actual?: string;
  evidence?: Evidence;
}

/** What a rule reports. The engine adds the rule's id and clause. */
export type Outcome = Omit<Finding, 'ruleId' | 'clause'>;

export interface Rule {
  id: RuleId;
  title: string;
  clause: string;
  /** First and last packing dates (YYYY-MM-DD, inclusive) the rule covers. */
  effectiveFrom: string;
  effectiveTo?: string;
  check(facts: LabelFacts, packedOn: string): Outcome[];
}

/** Checks saved before 27 December 2026 do not have a `source`. */
export type CheckResult = { rulesVersion: string; packedOn: string; source?: Source } & (
  | { status: 'checked'; verdict: 'pass' | 'fail' | 'review'; findings: Finding[] }
  | { status: 'exempt'; clause: string; reason: string }
  | { status: 'unsupported'; reason: string }
);
