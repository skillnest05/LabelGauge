import { hindi } from './text';

export type CaptionKind =
  | 'maker'
  | 'packer'
  | 'importer'
  | 'mrp'
  | 'unitPrice'
  | 'netQuantity'
  | 'quantity'
  | 'madeOn'
  | 'packedOn'
  | 'importedOn'
  | 'consumerCare'
  | 'countryOfOrigin'
  | 'madeIn'
  | 'commonName'
  /** Text that starts a different detail, so the one before it ends. */
  | 'other';

export interface Caption {
  kind: CaptionKind;
  start: number;
  end: number;
}

const AND = String.raw`\s*(?:&|and|,|/)\s*`;
/** The letters inside "manufactured" are easily misread in a photo. */
const MADE = String.raw`(?:man[ua]\p{L}{2,3}ctured|mfd|mfg|made|produced)\.?`;
const PACKED = String.raw`(?:re-?packed|packed|pkd)\.?`;
const SOLD = String.raw`(?:marketed|mktd|mkt|distributed|sold)\.?`;
const IMPORTED = String.raw`(?:imported|imp)\.?`;
const ANY_ROLE = `(?:${[MADE, PACKED, SOLD, IMPORTED].join('|')})`;
/** Made for a brand, or "under licence". */
const LICENCE = String.raw`(?:u\.?/?l\.?|under\s*lic(?:en[cs]e|\.)?)\s*`;
const BY_WHOM = String.raw`by(?:\s*/\s*(?:for|on\s*behalf\s*of))?(?:\s*&\s*(?:consumer|customer)\s*care(?:\s*details)?)?`;
const BY = String.raw`(?:${AND}${ANY_ROLE})*\s*(?:in\s*india\s*)?(?:${LICENCE})?${BY_WHOM}`;
/** A noun is a caption only when something follows it like a caption, not inside a sentence. */
const AS_CAPTION = String.raw`(?:'?s)?(?:\s*(?:name|address|details)(?:${AND}address)?)?(?=\s*(?:[:|/-]|$))`;
/** "at the manufacturer's address" is not a caption. */
const NOT_IN_SENTENCE = String.raw`(?<!(?:the|at|of|by|our)\s)`;
/** Short words such as "Pkd" need a date after them, or nothing. */
const DATE_NEXT = String.raw`(?=[\s:./-]*(?:\d|\p{L}{3,9}\.?[\s'-]*\d|$))`;
const MADE_NOUN = String.raw`(?:mfg|mfd|manufactur(?:e|ed|ing)|production)\.?`;
const PACK_NOUN = String.raw`(?:packed|pkd|packing|packaging)\.?`;
const WHEN = String.raw`(?:date|dt|month(?:${AND}year)?|year|on)\.?`;
const PERIOD = String.raw`(?:date|month(?:${AND}year)?|year)\s*(?:of|&)\s*(?:the\s*)?`;
const BUYER = String.raw`(?:consumer|customer|cust\.?)`;

const SOURCES: [CaptionKind, string][] = [
  ['maker', `${MADE}${BY}`],
  // Only an address follows, without the name of the company.
  ['maker', String.raw`${MADE}\s*at(?=\s*:)`],
  [
    'maker',
    String.raw`for\s*(?:mfg|mfd|manufacturing)\.?\s*(?:unit|address)(?=\s*,?\s*(?:see|refer))`,
  ],
  [
    'maker',
    String.raw`(?:name${AND}address\s*of\s*(?:the\s*)?|${NOT_IN_SENTENCE})(?:manufacturer|mfr\.?|maker)${AS_CAPTION}`,
  ],
  ['packer', `${PACKED}${BY}`],
  [
    'packer',
    String.raw`(?:name${AND}address\s*of\s*(?:the\s*)?|${NOT_IN_SENTENCE})packer${AS_CAPTION}`,
  ],
  ['importer', `${IMPORTED}${BY}`],
  [
    'importer',
    String.raw`(?:name${AND}address\s*of\s*(?:the\s*)?|${NOT_IN_SENTENCE})importer${AS_CAPTION}`,
  ],
  ['other', `${SOLD}${BY}`],
  // Who made the wrapper, not the product.
  [
    'other',
    String.raw`(?:pkg|pack(?:ag)?ing)\.?\s*(?:material|mat|mtrl|mtl|film)\.?\s*(?:is\s*)?${ANY_ROLE}${BY}`,
  ],
  [
    'other',
    String.raw`(?:blister|case|carton|box|bottle|tube|tub|jar|cap|pouch|laminate|container|wrapper|sachet)(?:\s*(?:case|pack))?\s*(?:is\s*)?(?:${ANY_ROLE}${BY}|manufacturer|mfr\.?)`,
  ],
  ['other', String.raw`(?:old|earlier|was)\s*m\.?\s?r\.?\s?p\.?`],
  [
    'mrp',
    String.raw`(?:new\s*)?(?:m\.?\s?r\.?\s?p\.?|max(?:imum|\.)?\s*ret\p{L}{2,4}\s*(?:sale\s*)?price|retail\s*sale\s*price)`,
  ],
  [
    'unitPrice',
    String.raw`u\.?\s?s\.?\s?p\.?|unit\s*(?:sale|selling|retail)?\s*price|price(?=\s*per\s)`,
  ],
  [
    'netQuantity',
    String.raw`nett?\s*(?:qty|quant\p{L}{0,3}ty|wt|weight|vol|volume|contents?|length|measure|mass)\.?`,
  ],
  ['quantity', String.raw`(?:contents?|quantity|qty\.?)(?=\s*(?:[:-]|\d))`],
  ['quantity', String.raw`^(?:weight|wt\.?)(?=\s*:?\s*\d)`],
  // The end of "Net vol. when packed:", when it is set on two lines.
  ['quantity', String.raw`^when\s*packed(?=\s*:?\s*\d)`],
  ['madeOn', String.raw`${PERIOD}(?:mfg|mfd|manufactur(?:e|ing)|production)\.?`],
  [
    'madeOn',
    String.raw`(?:${MADE_NOUN}\s*${WHEN}|(?:mfg|mfd|made|manufactured)\.?${DATE_NEXT})(?!\s*(?:&|and|by|lic))`,
  ],
  ['packedOn', String.raw`${PERIOD}(?:pkg|packing|packaging|packed)\.?`],
  [
    'packedOn',
    String.raw`(?<!when\s)(?:${PACK_NOUN}\s*${WHEN}|(?:pkd|packed)\.?${DATE_NEXT})(?!\s*(?:&|and|by))`,
  ],
  ['importedOn', String.raw`${PERIOD}import|import\s*(?:date|month)`],
  [
    'consumerCare',
    String.raw`(?:for\s*(?:any\s*)?|(?:reach|contact)\s*(?:our\s*)?)?${BUYER}\s*(?:care|complaints?|support|help\s?line|services?|relations?|feedback|quer(?:y|ies))`,
  ],
  [
    'consumerCare',
    String.raw`for\s*(?:any\s*)?(?:complaints?|feedback|quer(?:y|ies))|(?:complaints?|feedback|questions|helpline)(?=\s*[:?])`,
  ],
  ['countryOfOrigin', String.raw`country\s*of\s*origin|origin(?=\s*:)`],
  ['madeIn', String.raw`made\s*in|product\s*of(?=\s+[A-Z])`],
  [
    'commonName',
    String.raw`(?:common|generic|product)(?:\s*(?:/|or)\s*(?:common|generic))?\s*name|name\s*of\s*(?:the\s*)?(?:product|commodity)|(?:commodity|product)(?=\s*:)|^commodity$`,
  ],
  [
    'other',
    String.raw`best\s*before[^.;|]*?from[^.;|]*|best\s*before|use\s*(?:before|by)|expiry(?:\s*date)?|exp\.?\s*(?:date|dt)?(?=[\s.:]*\d)|exp\.?\s*(?:date|dt)`,
  ],
  [
    'other',
    String.raw`(?<!(?:of|the)\s)(?:batch(?=\s*(?:[:|-]|$|[a-z]*\d))|lot(?=\s*:)|(?:batch|lot|b\.)\s*(?:no|number)\.?)`,
  ],
  [
    'other',
    String.raw`(?:mfg|manufacturing|fssai)?\.?\s*lic(?:en[cs]e|\.)\s*(?:no|number)?\.?|fssai`,
  ],
  [
    'other',
    String.raw`(?:ingredients|directions|how to use|caution|warning|nutrition(?:al information)?|allergen(?: advice)?|storage|size|model|rating|website|coverage|serving size)(?=\s*(?::|per\s))`,
  ],
];

const HINDI_SOURCES: [CaptionKind, string][] = [
  ['maker', hindi('निर्माता', 'उत्पादक')],
  ['packer', hindi('पैककर्ता')],
  ['importer', hindi('आयातक')],
  ['mrp', hindi('अधिकतम खुदरा मूल्य', 'एम.आर.पी.', 'एमआरपी')],
  [
    'unitPrice',
    `${hindi('इकाई विक्रय मूल्य', 'इकाई बिक्री मूल्य', 'इकाई मूल्य')}|${hindi('प्रति')}(?=${hindi('ग्राम मूल्य')})`,
  ],
  [
    'netQuantity',
    `(?:${hindi('कुल')})?(?:${hindi('शुद्ध')}|${hindi('नेट')})(?:${hindi('मात्रा', 'वजन', 'भार', 'आयतन')})`,
  ],
  ['madeOn', `${hindi('निर्माण')}(?:${hindi('की')})?(?:${hindi('तिथि', 'तारीख', 'दिनांक', 'माह')})`],
  [
    'packedOn',
    `(?:${hindi('पैकिंग', 'पैकेजिंग')})(?:${hindi('की')})?(?:${hindi('तिथि', 'तारीख', 'दिनांक', 'माह')})`,
  ],
  ['consumerCare', `(?:${hindi('ग्राहक', 'उपभोक्ता')})(?:${hindi('सेवा', 'सहायता', 'शिकायत')})`],
  ['countryOfOrigin', hindi('मूल देश', 'उत्पत्ति का देश')],
  ['commonName', hindi('उत्पाद का नाम', 'वस्तु का नाम')],
  ['other', hindi('बैच', 'विपणनकर्ता', 'सामग्री')],
];

const PATTERNS: [CaptionKind, RegExp][] = [
  ...SOURCES.map(([kind, source]): [CaptionKind, RegExp] => [
    kind,
    new RegExp(String.raw`(?<![\p{L}\p{N}@])(?:${source})(?![\p{L}@])`, 'giu'),
  ]),
  ...HINDI_SOURCES.map(([kind, source]): [CaptionKind, RegExp] => [
    kind,
    new RegExp(`(?<![\\u0904-\\u0961\\uFFFD])\\uFFFD*(?:${source})`, 'gu'),
  ]),
];

function allMatches(text: string): Caption[] {
  return PATTERNS.flatMap(([kind, pattern]) =>
    [...text.matchAll(pattern)].map((match): Caption => ({
      kind,
      start: match.index,
      end: match.index + match[0].length,
    })),
  ).sort((a, b) => a.start - b.start || b.end - a.end);
}

/** The longest end of a split caption is "manufacture" or so. More than this is a sentence. */
const MAX_SPLIT_END = 20;

/** Finds a caption that starts on one line and ends on the next, such as "Consumer / Care:". */
export function findSplitCaption(line: string, next: string): Caption | undefined {
  const nextStart = line.length + 1;
  const firstOnNext = findCaptions(next)[0]?.start ?? Infinity;
  return allMatches(`${line} ${next}`).find(
    ({ start, end }) =>
      start < line.length &&
      end > nextStart &&
      end - nextStart <= Math.min(MAX_SPLIT_END, firstOnNext),
  );
}

/** Finds the captions in one line of plain text, from left to right. */
export function findCaptions(text: string): Caption[] {
  const all = allMatches(text);

  const kept: Caption[] = [];
  for (const caption of all) {
    const last = kept.at(-1);
    if (last && caption.start < last.end) continue;
    // "Net Qty / शुद्ध मात्रा" is one caption in two languages.
    const isRepeat =
      last?.kind === caption.kind && /^[\s/|(-]*$/.test(text.slice(last.end, caption.start));
    if (last && isRepeat) last.end = caption.end;
    else kept.push({ ...caption });
  }
  return kept;
}
