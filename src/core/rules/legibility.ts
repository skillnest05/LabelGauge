import { ANY_PANEL_MM, requiredLetterMm } from './panel';
import { at, compareSize, mm, worst } from './shared';
import type {
  FieldName,
  LabelFacts,
  Letters,
  LetterSize,
  Outcome,
  Rule,
  UnmeasurableReason,
} from './types';

const V1_START = '2024-01-01';

/**
 * The rule says only that colours must contrast "conspicuously". 4.5:1 is the WCAG AA level for
 * text. Below it we ask for review, because the law gives no number to fail against.
 */
const CLEAR_CONTRAST = 4.5;

const LABELS: Partial<Record<FieldName, string>> = {
  maker: "maker's details",
  packer: "packer's details",
  importer: "importer's details",
  countryOfOrigin: 'country of origin',
  commonName: 'common name',
  netQuantity: 'net quantity',
  madeOn: 'date of manufacture',
  mrp: 'MRP',
  unitPrice: 'unit price',
  consumerCare: 'consumer care details',
  dimensions: 'dimensions',
  bestBefore: 'best before date',
};

/** Details the rules require on this product, so their letter size matters. */
function requiredFields({ product }: LabelFacts): FieldName[] {
  const fields: FieldName[] = ['netQuantity', 'mrp', 'unitPrice', 'consumerCare'];

  // Rule 7(5): when another law also requires these details, size rules cover only the list above.
  if (product.category === 'food' || product.category === 'cosmetic') return fields;

  fields.push('commonName');
  if (product.special !== 'incense-sticks') fields.push('madeOn');
  if (product.imported) fields.push('importer', 'countryOfOrigin');
  else fields.push('maker');
  if (!product.imported && product.packedByAnotherCompany) fields.push('packer');
  if (product.sizeMatters) fields.push('dimensions');
  if (product.goesOff && product.category === 'general') fields.push('bestBefore');
  return fields;
}

const WHY_UNMEASURABLE: Record<UnmeasurableReason, string> = {
  'font-not-embedded': 'the font is not embedded in the PDF',
  'legacy-hindi-font':
    'it uses an older Hindi font. Turn the text into shapes or use a Unicode font',
  'unknown-letters': 'the PDF does not say which letters are used',
  'no-letters': 'it has no letters or digits',
  photo: 'no real size was marked on the photo',
  'photo-unclear': 'the photo is not clear enough there',
};

/** Said once, because the same is true of every detail in a photo. */
const PHOTO_NOTE =
  'A photo does not show real sizes. Mark one on it, or measure the letters on the pack.';

type MeasuredLetters = Extract<Letters, { state: 'measured' }>;

/** Runs a letter check on every required detail that is on the label. */
function checkLetters(
  facts: LabelFacts,
  check: (letters: MeasuredLetters, label: string) => Outcome | null,
): Outcome[] {
  const { category } = facts.product;
  const anotherLawApplies = category === 'food' || category === 'cosmetic';

  const required = requiredFields(facts).map((name) => facts.fields[name]);
  const lettersShown = required.flatMap((field) =>
    field.state === 'present' && field.letters ? [field.letters] : [],
  );
  const isPhoto = lettersShown.some(
    (letters) => letters.state === 'unmeasurable' && letters.reason === 'photo',
  );
  if (isPhoto && lettersShown.every((letters) => letters.state === 'unmeasurable')) {
    return [{ verdict: 'review', message: PHOTO_NOTE }];
  }

  const outcomes = requiredFields(facts).flatMap((name) => {
    const field = facts.fields[name];
    if (field.state !== 'present') return [];

    const label = LABELS[name] ?? name;
    const { letters } = field;
    const reason = letters?.state === 'unmeasurable' && letters.reason;
    const outcome = (letters?.state === 'measured' && check(letters, label)) || {
      verdict: 'review' as const,
      message: `The letters in the ${label} could not be measured${reason ? `: ${WHY_UNMEASURABLE[reason]}` : ''}.`,
    };

    // Rule 7(5) does not name the unit price, so a small one is doubtful rather than wrong.
    const isDoubtful = anotherLawApplies && name === 'unitPrice' && outcome.verdict === 'fail';
    return [at(name, field, isDoubtful ? { ...outcome, verdict: 'review' } : outcome)];
  });

  return outcomes.length > 0
    ? outcomes
    : [{ verdict: 'not-applicable', message: 'Checked once the label details are confirmed.' }];
}

function smallest(...sizes: (number | undefined)[]): number | undefined {
  const known = sizes.filter((size) => size !== undefined);
  return known.length > 0 ? Math.min(...known) : undefined;
}

function checkHeight(letters: MeasuredLetters, label: string, minimumMm: number): Outcome | null {
  const main = smallest(letters.digitsMm, letters.capitalsMm);
  const lowercase = smallest(letters.lowercaseMm, letters.otherScriptsMm);
  if (main === undefined && lowercase === undefined) return null;

  const expected = `at least ${mm(minimumMm)}`;
  const { errorMm } = letters;
  const mainVerdict = main === undefined ? 'pass' : compareSize(main, minimumMm, errorMm);
  if (main !== undefined && mainVerdict !== 'pass') {
    return {
      verdict: mainVerdict,
      message:
        mainVerdict === 'fail'
          ? `The letters in the ${label} are too small.`
          : `The letters in the ${label} are too close to the minimum size to be sure.`,
      expected,
      actual: mm(main, errorMm),
    };
  }
  if (lowercase !== undefined && compareSize(lowercase, minimumMm, errorMm) !== 'pass') {
    return {
      verdict: 'review',
      message: `Lowercase or Hindi letters in the ${label} may be too small. The rule says "any numeral and letter".`,
      expected,
      actual: mm(lowercase, errorMm),
    };
  }
  return {
    verdict: 'pass',
    message: `The letters in the ${label} are large enough.`,
    expected,
    actual: mm(smallest(main, lowercase) ?? 0, errorMm),
  };
}

/** Nobody measured the panel. Letters may still be too small, or large enough, for every size. */
function checkHeightOnAnyPanel(letters: MeasuredLetters, label: string): Outcome | null {
  const { least, most } = ANY_PANEL_MM;
  const smallestAllowed = checkHeight(letters, label, least);
  if (smallestAllowed?.verdict === 'fail') return smallestAllowed;
  const largestNeeded = checkHeight(letters, label, most);
  if (!largestNeeded || largestNeeded.verdict === 'pass') return largestNeeded;
  const { actual } = largestNeeded;
  return {
    verdict: 'review',
    message: `Enter the size of the main panel to check the letters in the ${label}.`,
    expected: `${mm(least)} to ${mm(most)}, by the size of the panel`,
    ...(actual && { actual }),
  };
}

function checkWidth(
  { narrowest, narrowestOther, errorMm }: MeasuredLetters,
  label: string,
): Outcome | null {
  const compare = (size: LetterSize) => {
    const verdict = compareSize(size.widthMm, size.heightMm / 3, errorMm);
    // One letter that was read wrongly in a photo, such as l for L, would look too narrow.
    return verdict === 'fail' && errorMm !== undefined ? 'review' : verdict;
  };
  const sizes = (size: LetterSize) => ({
    expected: `at least ${mm(size.heightMm / 3)}`,
    actual: mm(size.widthMm, errorMm),
  });

  if (narrowest && compare(narrowest) !== 'pass') {
    const verdict = compare(narrowest);
    const message =
      verdict === 'fail'
        ? `The letters in the ${label} are too narrow.`
        : `The letters in the ${label} are too close to the minimum width to be sure.`;
    return { verdict, message, ...sizes(narrowest) };
  }
  if (narrowestOther && compare(narrowestOther) !== 'pass') {
    const message = `Lowercase letters, Hindi letters or a J in the ${label} may be too narrow.`;
    return { verdict: 'review', message, ...sizes(narrowestOther) };
  }
  const checked = narrowest ?? narrowestOther;
  if (!checked) return null;
  const message = `The letters in the ${label} are wide enough. 1, i, I, l and j are not counted.`;
  return { verdict: 'pass', message, ...sizes(checked) };
}

export const legibilityRules: Rule[] = [
  {
    id: 'LG-12',
    title: 'Letter height',
    clause: 'Rule 7(2), Table I',
    effectiveFrom: V1_START,
    check(facts) {
      if (!facts.panel) return checkLetters(facts, checkHeightOnAnyPanel);
      const minimumMm = requiredLetterMm(facts);
      return checkLetters(facts, (letters, label) => checkHeight(letters, label, minimumMm));
    },
  },
  {
    id: 'LG-13',
    title: 'Letter width',
    clause: 'Rule 7(3)',
    effectiveFrom: V1_START,
    check: (facts) => checkLetters(facts, checkWidth),
  },
  {
    id: 'LG-15',
    title: 'Contrast of MRP and net quantity',
    clause: 'Rule 9(1)(b)',
    effectiveFrom: V1_START,
    check({ panel, fields }) {
      if (panel?.marking === 'moulded') {
        return [
          {
            verdict: 'not-applicable',
            message: 'Moulded text does not need a contrasting colour.',
          },
        ];
      }
      const outcomes = (['mrp', 'netQuantity'] as const).flatMap((name): Outcome[] => {
        const field = fields[name];
        if (field.state !== 'present') return [];
        const ratio = field.value.contrastRatio;
        const label = LABELS[name] ?? name;
        if (ratio === undefined) {
          const message = `The contrast of the ${label} was not measured.`;
          return [at(name, field, { verdict: 'review', message })];
        }
        const actual = `${Math.floor(ratio * 10) / 10}:1`;
        return [
          at(
            name,
            field,
            ratio >= CLEAR_CONTRAST
              ? { verdict: 'pass', message: `The ${label} stands out clearly.`, actual }
              : {
                  verdict: 'review',
                  message: `The ${label} may not stand out enough. The rule gives no exact number.`,
                  actual,
                },
          ),
        ];
      });
      return outcomes.length > 0
        ? outcomes
        : [{ verdict: worst([]), message: 'Checked once the MRP and net quantity are confirmed.' }];
    },
  },
];
