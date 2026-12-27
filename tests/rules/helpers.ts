import { checkLabel } from '../../src/core/rules';
import type {
  Field,
  Finding,
  LabelFacts,
  LabelFields,
  Letters,
  Product,
  RuleId,
  Verdict,
} from '../../src/core/rules';

export const PACKED_ON = '2026-12-01';

/** Comfortably above the 2.5 mm needed on the example 120 x 90 mm panel. */
export const goodLetters: Letters = {
  state: 'measured',
  digitsMm: 3,
  capitalsMm: 3,
  lowercaseMm: 2.7,
  narrowest: { widthMm: 1.5, heightMm: 3 },
};

export function present<T>(value: T, letters: Letters = goodLetters): Field<T> {
  return { state: 'present', value, letters };
}

const party = {
  name: 'Kaveri Home Care Pvt Ltd',
  address: '14 Residency Road, Bengaluru, Karnataka 560025',
};

/** A 500 g general product that meets every rule. Each test changes only what it is about. */
export function goodLabel(
  fields: Partial<LabelFields> = {},
  product: Partial<Product> = {},
  rest: Partial<Omit<LabelFacts, 'fields' | 'product'>> = {},
): LabelFacts {
  return {
    source: 'artwork',
    placement: 'together',
    stickers: null,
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
    panel: { marking: 'printed', shape: 'box', heightMm: 120, widthMm: 90 },
    fields: {
      maker: present(party),
      packer: { state: 'missing' },
      importer: { state: 'missing' },
      countryOfOrigin: { state: 'missing' },
      commonName: present({ text: 'Dishwash powder' }),
      netQuantity: present(quantity()),
      madeOn: present({ month: 11, year: 2026 }),
      mrp: present({ paise: 12500, saysInclusiveOfAllTaxes: true, contrastRatio: 12 }),
      unitPrice: present({ paise: 25, per: 'g' }),
      consumerCare: present({
        name: 'Customer Care',
        address: '14 Residency Road, Bengaluru 560025',
        phone: '1800 123 4567',
        email: 'care@example.com',
      }),
      dimensions: { state: 'missing' },
      bestBefore: { state: 'missing' },
      originDot: { state: 'missing' },
      ...fields,
    },
    otherText: 'For sparkling plates.',
    inEnglishOrHindi: true,
    ...rest,
  };
}

export function quantity(changes: Partial<QuantityValue> = {}): QuantityValue {
  return {
    kind: 'mass',
    amountMilli: 500_000,
    unitShown: 'g',
    text: 'Net Qty 500 g',
    clearSpace: { aboveMm: 5, belowMm: 5, leftMm: 8, rightMm: null },
    contrastRatio: 12,
    ...changes,
  };
}
type QuantityValue = Extract<LabelFields['netQuantity'], { state: 'present' }>['value'];

export function findingsFor(facts: LabelFacts, ruleId: RuleId, packedOn = PACKED_ON): Finding[] {
  const result = checkLabel(facts, packedOn);
  if (result.status !== 'checked') throw new Error(`Label was not checked: ${result.status}`);
  return result.findings.filter((finding) => finding.ruleId === ruleId);
}

/** The most serious verdict a rule gave. */
export function verdictOf(facts: LabelFacts, ruleId: RuleId, packedOn = PACKED_ON): Verdict {
  const verdicts = findingsFor(facts, ruleId, packedOn).map((finding) => finding.verdict);
  const order: Verdict[] = ['fail', 'review', 'pass', 'not-applicable'];
  const worst = order.find((verdict) => verdicts.includes(verdict));
  if (!worst) throw new Error(`${ruleId} reported nothing`);
  return worst;
}
