import { checkLabel, requiredLetterMm } from '../rules';
import type { FieldName, Finding, LabelFacts, LabelFields, Letters, Party } from '../rules/types';
import { allowedUnits, expectedUnitPricePaise, isOneUnit, UNIT_MILLI } from '../rules/unit-price';

export type DateKind = 'made' | 'packed' | 'imported';

export interface PanelEntry {
  field: FieldName;
  text: string;
}

/** Something only the user can supply before a panel can be made. */
export interface Need {
  field?: FieldName;
  message: string;
}

export interface PanelPlan {
  /** What to print, in order. */
  entries: PanelEntry[];
  needs: Need[];
  /** The label as it will be once the panel is printed. */
  facts: LabelFacts;
  minimumLetterMm: number;
}

const DATE_CAPTIONS: Record<DateKind, string> = {
  made: 'Mfg. Date',
  packed: 'Date of Packing',
  imported: 'Month and Year of Import',
};

const ORDER: FieldName[] = [
  'commonName',
  'netQuantity',
  'mrp',
  'unitPrice',
  'madeOn',
  'maker',
  'packer',
  'importer',
  'countryOfOrigin',
  'consumerCare',
  'dimensions',
  'bestBefore',
];

/** The panel's font covers these. Other letters would come out blank. */
const PRINTABLE = /^[\x20-\x7e\u00a1-\u00ac\u00ae-\u00ff]*$/;

/**
 * Works out what a correct panel says. It fixes units, sums, wording and sizes. It never makes up a
 * fact, so anything it cannot work out is listed in `needs`.
 */
export function planPanel(facts: LabelFacts, packedOn: string, date: DateKind = 'made'): PanelPlan {
  const minimumLetterMm = requiredLetterMm(facts);
  if (!facts.panel) {
    const message =
      'Go back to “Pack” and enter the size of the main panel. It sets the letter size.';
    return { entries: [], needs: [{ message }], facts, minimumLetterMm };
  }
  const corrected = correct(facts, minimumLetterMm);
  const result = checkLabel(corrected, packedOn);
  if (result.status !== 'checked') {
    return {
      entries: [],
      needs: [{ message: result.reason }],
      facts: corrected,
      minimumLetterMm,
    };
  }

  const texts = wording(corrected, date);
  const needs = new Map<FieldName | undefined, Need>();
  for (const finding of result.findings.filter((item) => needsUser(item, corrected))) {
    const { field, message } = finding;
    if (!needs.has(field)) needs.set(field, { ...(field && { field }), message });
  }
  for (const [field, text] of Object.entries(texts) as [FieldName, string][]) {
    if (!PRINTABLE.test(text) && !needs.has(field)) {
      needs.set(field, {
        field,
        message: 'Type this in English letters. The panel font has no others.',
      });
    }
  }
  const place = ({ field }: Need) => (field ? ORDER.indexOf(field) : -1);
  return {
    entries: ORDER.flatMap((field) => (texts[field] ? [{ field, text: texts[field] }] : [])),
    needs: [...needs.values()].sort((a, b) => place(a) - place(b)),
    facts: corrected,
    minimumLetterMm,
  };
}

/** Whether a finding is about a fact that only the user knows. */
function needsUser({ verdict, field, ruleId }: Finding, { fields }: LabelFacts): boolean {
  // The coloured dot belongs on the main panel, not among these details.
  if (!field || field === 'originDot') return false;
  // The unit price is worked out, so only the MRP and quantity can be asked for.
  if (field === 'unitPrice' || ruleId === 'LG-10') return false;
  return verdict === 'fail' || fields[field].state === 'unknown';
}

/** The facts with every fixable mistake fixed, printed large enough and with enough space. */
function correct(facts: LabelFacts, minimumLetterMm: number): LabelFacts {
  const size = minimumLetterMm + 0.1;
  const letters: Letters = {
    state: 'measured',
    digitsMm: size,
    capitalsMm: size,
    lowercaseMm: size,
    narrowest: { widthMm: size, heightMm: size },
  };
  const reprint = <T extends { state: string }>(field: T): T => {
    if (field.state !== 'present') return field;
    // The old place on the artwork says nothing about the new panel.
    return { ...field, letters, evidence: undefined } as unknown as T;
  };
  const fields = Object.fromEntries(
    Object.entries(facts.fields).map(([name, field]) => [name, reprint(field)]),
  ) as unknown as LabelFields;

  const { netQuantity, mrp } = fields;
  if (netQuantity.state === 'present') {
    const { value } = netQuantity;
    const unitShown = allowedUnits(value).at(-1) ?? 'piece';
    const amount = value.amountMilli / UNIT_MILLI[unitShown];
    const unit = unitShown === 'piece' && amount !== 1 ? 'pieces' : unitShown;
    const space = 3 * size;
    netQuantity.value = {
      ...value,
      unitShown,
      text: `Net Quantity: ${amount} ${unit}`,
      contrastRatio: 21,
      clearSpace: { aboveMm: space, belowMm: space, leftMm: space, rightMm: space },
    };
  }
  if (mrp.state === 'present') {
    mrp.value = { ...mrp.value, saysInclusiveOfAllTaxes: true, contrastRatio: 21 };
  }

  fields.unitPrice = { state: 'missing' };
  const canDivide = netQuantity.state === 'present' && netQuantity.value.amountMilli > 0;
  if (canDivide && mrp.state === 'present' && !isOneUnit(netQuantity.value)) {
    const per = allowedUnits(netQuantity.value).at(-1) ?? 'piece';
    const paise = expectedUnitPricePaise(mrp.value.paise, netQuantity.value, per);
    fields.unitPrice = { state: 'present', value: { paise, per }, letters };
  }
  // It replaces the printed label, so nothing on it is covered or changed.
  const stickers = facts.stickers && 'none';
  return { ...facts, stickers, fields, otherText: '', inEnglishOrHindi: true };
}

const rupees = (paise: number) => `Rs. ${(paise / 100).toFixed(2)}`;

function tidy(text: string): string {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[‐-―]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[,;]+$/, '');
}

/** A part that a full stop follows, so it must not end with one of its own. */
const sentence = (text: string) => tidy(text).replace(/\.$/, '');

function wording(
  { fields, product }: LabelFacts,
  date: DateKind,
): Partial<Record<FieldName, string>> {
  const texts: Partial<Record<FieldName, string>> = {};
  const { commonName, netQuantity, mrp, unitPrice, madeOn, countryOfOrigin, consumerCare } = fields;
  const { dimensions, bestBefore } = fields;
  if (commonName.state === 'present') {
    texts.commonName = `Generic Name: ${tidy(commonName.value.text)}`;
  }
  if (netQuantity.state === 'present') texts.netQuantity = netQuantity.value.text;
  if (mrp.state === 'present') {
    texts.mrp = `MRP: ${rupees(mrp.value.paise)} (Inclusive of all taxes)`;
  }
  if (unitPrice.state === 'present') {
    const { paise, per } = unitPrice.value;
    texts.unitPrice = `Unit Sale Price: ${rupees(paise)} per ${per}`;
  }
  if (madeOn.state === 'present') {
    const { month, year } = madeOn.value;
    texts.madeOn = `${DATE_CAPTIONS[date]}: ${String(month).padStart(2, '0')}/${year}`;
  }

  const party = ({ name, address }: Party) =>
    [tidy(name), sentence(address)].filter(Boolean).join(', ');
  const captions = { maker: 'Manufactured by', packer: 'Packed by', importer: 'Imported by' };
  for (const role of ['maker', 'packer', 'importer'] as const) {
    const field = fields[role];
    const applies = product.imported ? role === 'importer' : role !== 'importer';
    if (applies && field.state === 'present') {
      texts[role] = `${captions[role]}: ${party(field.value)}`;
    }
  }
  if (product.imported && countryOfOrigin.state === 'present') {
    texts.countryOfOrigin = `Country of Origin: ${tidy(countryOfOrigin.value.text)}`;
  }
  if (consumerCare.state === 'present') {
    const { name, address, phone, email } = consumerCare.value;
    const parts = [
      party({ name, address }),
      phone && `Phone: ${sentence(phone)}`,
      email && `Email: ${sentence(email)}`,
    ];
    texts.consumerCare = `Consumer Care: ${parts.filter(Boolean).join('. ')}`;
  }
  if (dimensions.state === 'present') {
    const text = tidy(dimensions.value.text);
    texts.dimensions = /^(size|dimension)/i.test(text) ? text : `Dimensions: ${text}`;
  }
  if (bestBefore.state === 'present') {
    const text = tidy(bestBefore.value.text);
    texts.bestBefore = /^(best before|use by)/i.test(text) ? text : `Best Before: ${text}`;
  }
  return texts;
}
