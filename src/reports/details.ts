import { FIELD_LABELS } from '../components/checker/wording';
import { rupees } from '../core/rules/shared';
import type { CheckResult, FieldName, LabelFacts, LabelFields } from '../core/rules/types';

const MONTHS =
  'January February March April May June July August September October November December'.split(
    ' ',
  );

const joined = (...texts: string[]) => texts.filter(Boolean).join(', ');

/** How each detail reads in a sentence. */
const WORDS: { [F in FieldName]: (value: ValueOf<F>) => string } = {
  commonName: ({ text }) => text,
  netQuantity: ({ text }) => text,
  mrp: ({ paise, saysInclusiveOfAllTaxes }) =>
    `${rupees(paise)}${saysInclusiveOfAllTaxes ? ', inclusive of all taxes' : ''}`,
  unitPrice: ({ paise, per }) => `${rupees(paise)} per ${per === 'other' ? 'something else' : per}`,
  madeOn: ({ month, year }) => `${MONTHS[month - 1]} ${year}`,
  maker: ({ name, address }) => joined(name, address),
  packer: ({ name, address }) => joined(name, address),
  importer: ({ name, address }) => joined(name, address),
  countryOfOrigin: ({ text }) => text,
  consumerCare: ({ name, address, phone, email }) => joined(name, address, phone, email),
  dimensions: ({ text }) => text,
  bestBefore: ({ text }) => text,
  originDot: ({ colour }) => (colour === 'other' ? 'Another colour' : `A ${colour} dot`),
};
type ValueOf<F extends FieldName> = Extract<LabelFields[F], { state: 'present' }>['value'];

/**
 * The details that someone confirmed on a label, in words. A detail that is not there is only named
 * when this product needs it.
 */
export function labelDetails(
  { fields }: LabelFacts,
  result: CheckResult,
): { label: string; value: string }[] {
  const findings = result.status === 'checked' ? result.findings : [];
  const isNeeded = (name: FieldName) =>
    findings.some(({ field, verdict }) => field === name && verdict !== 'not-applicable');
  return (Object.keys(WORDS) as FieldName[]).flatMap((name) => {
    // Checks saved before the end of December 2026 do not have the newest details.
    const field = (fields as Partial<LabelFields>)[name];
    if (!field || field.state === 'unknown') return [];
    if (field.state === 'missing' && !isNeeded(name)) return [];
    const inWords = WORDS[name] as (value: unknown) => string;
    return [
      {
        label: FIELD_LABELS[name],
        value: field.state === 'missing' ? 'Not on the label' : inWords(field.value) || 'Empty',
      },
    ];
  });
}
