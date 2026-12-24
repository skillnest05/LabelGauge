import { isBlank, mayUseQr, required, withPlainDigits } from './shared';
import type { Field, LabelFacts, Outcome, Party, Rule } from './types';

const V1_START = '2024-01-01';

/** Six digits together, or 3 + 3 with a space. The spaced form must not be part of a phone number. */
const PIN_CODE = /(?<!\d)[1-9]\d{5}(?!\d)|(?<!\d|\d[\s-])[1-9]\d{2}\s\d{3}(?!\d|[\s-]\d)/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function checkParty(party: Party, label: string, addressMayUseQr: boolean): Outcome {
  if (isBlank(party.name)) return { verdict: 'fail', message: `The ${label}'s name is missing.` };
  if (addressMayUseQr && isBlank(party.address)) {
    return { verdict: 'pass', message: `The ${label} is named and the address is in the QR code.` };
  }

  const address = withPlainDigits(party.address);
  if (!PIN_CODE.test(address)) {
    return { verdict: 'fail', message: `The ${label}'s address has no 6-digit PIN code.` };
  }
  const words = address
    .replace(PIN_CODE, ' ')
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean);
  if (words.length < 3) {
    return {
      verdict: 'review',
      message: `The ${label}'s address looks short. It needs the street, city, State and PIN code.`,
    };
  }
  return { verdict: 'pass', message: `The ${label}'s name and address are shown with a PIN code.` };
}

function requiredParties({ product, fields }: LabelFacts) {
  if (product.imported) return [['importer', fields.importer]] as const;
  const maker = ['maker', fields.maker] as const;
  return product.packedByAnotherCompany ? ([maker, ['packer', fields.packer]] as const) : [maker];
}

function checkText(
  field: Field<{ text: string }>,
  name: 'countryOfOrigin' | 'commonName',
  label: string,
) {
  return required(name, field, label, ({ text }) =>
    isBlank(text)
      ? { verdict: 'fail', message: `The ${label} is blank.` }
      : { verdict: 'pass', message: `The ${label} is shown.` },
  );
}

export const detailRules: Rule[] = [
  {
    id: 'LG-01',
    title: 'Maker, packer or importer',
    clause: 'Rule 6(1)(a) and 10(1)',
    effectiveFrom: V1_START,
    check(facts) {
      if (facts.product.category === 'food') {
        return [
          {
            verdict: 'review',
            message:
              'Food safety law sets the name and address rules for food. Check them separately.',
          },
        ];
      }
      return requiredParties(facts).map(([name, field]) =>
        required(name, field, `${name}'s name and address`, (party) =>
          checkParty(party, name, mayUseQr(facts.product)),
        ),
      );
    },
  },
  {
    id: 'LG-02',
    title: 'Country of origin',
    clause: 'Rule 6(1)(aa)',
    effectiveFrom: V1_START,
    check({ product, fields }) {
      if (!product.imported) {
        return [{ verdict: 'not-applicable', message: 'Only imported products need this.' }];
      }
      return [checkText(fields.countryOfOrigin, 'countryOfOrigin', 'country of origin')];
    },
  },
  {
    id: 'LG-03',
    title: 'Common name of the product',
    clause: 'Rule 6(1)(b)',
    effectiveFrom: V1_START,
    check({ product, fields }) {
      if (fields.commonName.state === 'missing' && mayUseQr(product)) {
        return [{ verdict: 'pass', message: 'The common name may be given in the QR code.' }];
      }
      return [checkText(fields.commonName, 'commonName', 'common name of the product')];
    },
  },
  {
    id: 'LG-08',
    title: 'Month and year of manufacture',
    clause: 'Rule 6(1)(d)',
    effectiveFrom: V1_START,
    check({ product, fields }, packedOn) {
      if (product.special === 'incense-sticks') {
        return [{ verdict: 'not-applicable', message: 'Incense sticks do not need this date.' }];
      }
      if (product.category === 'food' || product.category === 'cosmetic') {
        const law = product.category === 'food' ? 'food safety law' : 'the Drugs Rules, 1945';
        const message = `The date rules for this product come from ${law}. Check them separately.`;
        return [{ verdict: 'review', message }];
      }
      const packedMonth = Number(packedOn.slice(0, 4)) * 12 + Number(packedOn.slice(5, 7));
      return [
        required('madeOn', fields.madeOn, 'month and year of manufacture', ({ month, year }) => {
          const isRealDate =
            Number.isInteger(month) &&
            Number.isInteger(year) &&
            month >= 1 &&
            month <= 12 &&
            year >= 2000;
          if (!isRealDate) {
            return {
              verdict: 'fail',
              message: 'The date of manufacture is not a real month and year.',
            };
          }
          const monthsAhead = year * 12 + month - packedMonth;
          if (monthsAhead > 1) {
            return {
              verdict: 'fail',
              message: 'The date of manufacture is after the packing date.',
            };
          }
          if (monthsAhead === 1) {
            return {
              verdict: 'review',
              message:
                'The date is one month after packing. This is allowed only when the earlier packaging ran out.',
            };
          }
          return { verdict: 'pass', message: 'The month and year of manufacture are shown.' };
        }),
      ];
    },
  },
  {
    id: 'LG-09',
    title: 'MRP',
    clause: 'Rule 6(1)(e)',
    effectiveFrom: V1_START,
    check({ fields }) {
      return [
        required('mrp', fields.mrp, 'MRP', ({ paise, saysInclusiveOfAllTaxes }) => {
          if (paise === 0) return { verdict: 'fail', message: 'The MRP must be more than zero.' };
          return saysInclusiveOfAllTaxes
            ? { verdict: 'pass', message: 'The MRP is shown as inclusive of all taxes.' }
            : { verdict: 'fail', message: 'The MRP must say "inclusive of all taxes".' };
        }),
      ];
    },
  },
  {
    id: 'LG-11',
    title: 'Consumer care details',
    clause: 'Rule 6(2)',
    effectiveFrom: V1_START,
    check({ product, fields }) {
      return [
        required('consumerCare', fields.consumerCare, 'consumer care contact', (care) => {
          const phoneDigits = withPlainDigits(care.phone).replace(/\D/g, '').length;
          const missing = [
            !mayUseQr(product) && isBlank(care.name) && 'name',
            !mayUseQr(product) && isBlank(care.address) && 'address',
            phoneDigits === 0 && 'phone number',
            !EMAIL.test(care.email.trim()) && 'valid email address',
          ].filter((part) => part !== false);

          if (missing.length > 0) {
            return { verdict: 'fail', message: `Consumer care needs: ${missing.join(', ')}.` };
          }
          return phoneDigits < 8
            ? { verdict: 'review', message: 'The consumer care phone number looks too short.' }
            : { verdict: 'pass', message: 'The consumer care details are complete.' };
        }),
      ];
    },
  },
  {
    id: 'LG-16',
    title: 'English or Hindi',
    clause: 'Rule 9(4)',
    effectiveFrom: V1_START,
    check({ inEnglishOrHindi }) {
      if (inEnglishOrHindi === null) {
        return [
          {
            verdict: 'review',
            message: 'Confirm that the required details are in English or Hindi.',
          },
        ];
      }
      return [
        inEnglishOrHindi
          ? { verdict: 'pass', message: 'The required details are in English or Hindi.' }
          : { verdict: 'fail', message: 'The required details must be in English or Hindi.' },
      ];
    },
  },
  {
    // G.S.R. 826(E) of 21 September 2026 removed rule 6(8) and made the dot optional.
    id: 'LG-17',
    title: 'Green, red or brown dot on cosmetics',
    clause: 'Rule 6(8)',
    effectiveFrom: V1_START,
    effectiveTo: '2026-09-20',
    check({ product, fields }) {
      if (product.category !== 'cosmetic') {
        return [
          {
            verdict: 'not-applicable',
            message: 'Only soap, shampoo, toothpaste and cosmetics need a dot.',
          },
        ];
      }
      return [
        required(
          'originDot',
          fields.originDot,
          'green, red or brown dot',
          ({ colour, atTopOfPanel }) => {
            if (colour === 'other') {
              return { verdict: 'fail', message: 'The dot must be green, red or brown.' };
            }
            if (atTopOfPanel === null) {
              return {
                verdict: 'review',
                message: 'Confirm that the dot is at the top of the main panel.',
              };
            }
            return atTopOfPanel
              ? { verdict: 'pass', message: 'The dot is at the top of the main panel.' }
              : { verdict: 'fail', message: 'The dot must be at the top of the main panel.' };
          },
        ),
      ];
    },
  },
];
