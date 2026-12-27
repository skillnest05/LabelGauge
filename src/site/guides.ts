import {
  checkLabel,
  type Finding,
  type LabelFacts,
  type RuleId,
  type Verdict,
} from '../core/rules';
import { EXAMPLE_PACKED_ON, exampleLabel } from './example-label';

export interface GuideExample {
  /** What is printed on the pack. */
  label: string;
  rule: RuleId;
  verdict: Verdict;
  facts: LabelFacts;
  packedOn?: string;
}

export interface Guide {
  slug: string;
  /** Short name for menus. */
  name: string;
  title: string;
  description: string;
  /** Answers the question in the title straight away. */
  answer: string;
  points: string[];
  rules: RuleId[];
  examples: GuideExample[];
  /** Where our reading of the rule is a choice, or another law may apply. */
  note?: string;
  tool?: { href: string; label: string };
}

export const SOURCE = {
  label: 'Department of Consumer Affairs: the rules with amendments up to March 2022',
  href: 'https://consumeraffairs.gov.in/public/upload/admin/cmsfiles/whatsnews/Book_on_Legal_Metrology_Packaged_Commodities_Rules,2011_with_all_amendments_whatsnews.pdf',
};
export const DOT_SOURCE = {
  label: 'G.S.R. 826(E) of 21 September 2026 (a copy of the gazette notice)',
  href: 'https://worldtradescanner.com/276373-G.S.R.%20826(E)-21.09.2026.pdf',
};
/** The day the guides and the engine were last compared with the sources. */
export const CHECKED_ON = '2026-12-24';

const quantity = (text: string, changes: object = {}) =>
  exampleLabel({
    netQuantity: {
      kind: 'mass',
      amountMilli: 500_000,
      unitShown: 'g',
      text,
      clearSpace: { aboveMm: 5, belowMm: 5, leftMm: 8, rightMm: 8 },
      contrastRatio: 12,
      ...changes,
    },
  });
const care = { name: 'Customer Care', address: '14 Residency Road, Bengaluru 560025' };
const letters = (digitsMm: number, widthMm = digitsMm / 2) =>
  exampleLabel(
    {},
    {
      panel: { marking: 'printed', shape: 'box', heightMm: 120, widthMm: 80 },
      letters: {
        state: 'measured',
        digitsMm,
        capitalsMm: digitsMm,
        narrowest: { widthMm, heightMm: digitsMm },
      },
    },
  );
const cosmetic = (dot?: 'green' | 'other') =>
  exampleLabel(dot ? { originDot: { colour: dot, atTopOfPanel: true } } : {}, {
    product: { category: 'cosmetic' },
  });

export const GUIDES: Guide[] = [
  {
    slug: 'letter-size',
    name: 'Letter size',
    title: 'Minimum letter size on a pack label',
    description:
      'How tall and wide the letters on an Indian pack label must be, by panel size, with examples and the exact rule.',
    answer:
      'The letters and digits in the required details must be 1 to 6 mm tall. The height depends on the area of the main panel. A 120 × 80 mm panel is 96 cm², so it needs 1.5 mm.',
    points: [
      'Up to 50 cm²: 1 mm. Up to 100 cm²: 1.5 mm. Up to 500 cm²: 2.5 mm. Up to 2,500 cm²: 4 mm. Larger: 6 mm.',
      'Letters that are blown, formed or moulded into the pack need more: 2, 3, 4, 6 and 6 mm.',
      'Each letter must be at least one third as wide as it is tall. The digit 1 and the letters i, I and l are left out.',
      'For a box, the panel is the height times the width of the main side. For a can or bottle, it is 40% of the height times the distance around it.',
      'Point size is not letter height. Digits in 6 pt Arial are only about 1.5 mm tall.',
    ],
    rules: ['LG-12', 'LG-13'],
    examples: [
      {
        label: '1.28 mm on a 120 × 80 mm panel',
        rule: 'LG-12',
        verdict: 'fail',
        facts: letters(1.28),
      },
      {
        label: '1.6 mm on a 120 × 80 mm panel',
        rule: 'LG-12',
        verdict: 'pass',
        facts: letters(1.6),
      },
      {
        label: '2 mm tall but only 0.5 mm wide',
        rule: 'LG-13',
        verdict: 'fail',
        facts: letters(2, 0.5),
      },
    ],
    note: 'The rule says “any numeral and letter” but does not say how to measure small letters. We fail digits and capitals that are too small, and ask you to review small letters.',
    tool: { href: '/tools/label-text-size', label: 'Find the size for your panel' },
  },
  {
    slug: 'unit-price',
    name: 'Unit price',
    title: 'Unit sale price on packs in India',
    description:
      'When a pack needs a unit sale price, which unit to use and how to round it, with worked examples and the exact rule.',
    answer:
      'Most packs must show the price for one gram, millilitre, centimetre or piece as well as the MRP. Divide the MRP by the net quantity and round to the nearest paisa.',
    points: [
      'Below 1 kg use a price per gram. Above 1 kg use a price per kilogram.',
      'Litres and metres work the same way: per ml or cm below one, per litre or metre above one.',
      'Things sold by number need a price for each piece.',
      'No unit price is needed when it would equal the MRP, such as on a pack of one piece.',
    ],
    rules: ['LG-10'],
    examples: [
      {
        label: 'MRP Rs 125, 500 g, Rs 0.25 per g',
        rule: 'LG-10',
        verdict: 'pass',
        facts: exampleLabel(),
      },
      {
        label: 'MRP Rs 125, 500 g, Rs 0.35 per g',
        rule: 'LG-10',
        verdict: 'fail',
        facts: exampleLabel({ unitPrice: { paise: 35, per: 'g' } }),
      },
      {
        label: 'MRP Rs 125, 500 g, Rs 250 per kg',
        rule: 'LG-10',
        verdict: 'fail',
        facts: exampleLabel({ unitPrice: { paise: 25_000, per: 'kg' } }),
      },
    ],
    note: 'The rule covers less than and more than 1 kg, 1 litre and 1 metre, but not exactly one. We check the maths there and ask you to review the unit.',
    tool: { href: '/tools/unit-price-calculator', label: 'Work out a unit price' },
  },
  {
    slug: 'net-quantity',
    name: 'Net quantity',
    title: 'How to write net quantity on a pack',
    description:
      'The right unit, wording and clear space for the net quantity on an Indian pack label, with examples and the exact rules.',
    answer:
      'Give the amount without the packaging, in grams below 1 kg and kilograms from 1 kg. Leave clear space around it and do not add words such as “about” or “minimum”.',
    points: [
      'Use g, ml or cm below one kilogram, litre or metre, and kg, L or m above. At exactly one, either is allowed.',
      'For things sold by number, say what is counted, such as “10 pieces”. Dozen, score and gross are not allowed.',
      'Keep other print away: one digit height above and below, and two digit heights on the left and right.',
      '“When packed” is allowed only for goods listed in the Third Schedule, whose weight changes a lot.',
      'The digits must stand out clearly from the background colour.',
    ],
    rules: ['LG-04', 'LG-05', 'LG-06', 'LG-07', 'LG-14', 'LG-15'],
    examples: [
      {
        label: 'Net Qty: 500 g',
        rule: 'LG-05',
        verdict: 'pass',
        facts: quantity('Net Qty: 500 g'),
      },
      {
        label: 'Net Qty: 0.5 kg',
        rule: 'LG-05',
        verdict: 'fail',
        facts: quantity('Net Qty: 0.5 kg', { unitShown: 'kg' }),
      },
      {
        label: 'Net Qty: 1 dozen',
        rule: 'LG-06',
        verdict: 'fail',
        facts: quantity('Net Qty: 1 dozen', {
          kind: 'count',
          amountMilli: 12_000,
          unitShown: 'piece',
        }),
      },
      {
        label: 'Net Qty: about 500 g',
        rule: 'LG-07',
        verdict: 'review',
        facts: quantity('Net Qty: about 500 g'),
      },
    ],
    note: 'The rule does not give a number for contrast. We pass 4.5 to 1, the level used for readable web text, and ask you to review anything lower.',
  },
  {
    slug: 'mrp',
    name: 'MRP',
    title: 'How to print the MRP on a pack',
    description:
      'What the MRP on an Indian pack must say, how it must look, and when a price sticker is allowed, with the exact rule.',
    answer:
      'Print the maximum retail price in rupees and say that it is inclusive of all taxes. “MRP Rs 125.00 (incl. of all taxes)” is enough.',
    points: [
      'The words “inclusive of all taxes” or “incl. of all taxes” are required.',
      'The digits must stand out clearly from the background and meet the minimum letter size.',
      'A sticker may lower the MRP, but it must not cover the printed price.',
      'Nobody may rub out, smudge or raise the price once it is printed. That includes shops.',
      'Most packs also need a unit price.',
    ],
    rules: ['LG-09', 'LG-15', 'LG-19'],
    examples: [
      {
        label: 'MRP Rs 125.00 (incl. of all taxes)',
        rule: 'LG-09',
        verdict: 'pass',
        facts: exampleLabel(),
      },
      {
        label: 'MRP Rs 125.00',
        rule: 'LG-09',
        verdict: 'fail',
        facts: exampleLabel({
          mrp: { paise: 12_500, saysInclusiveOfAllTaxes: false, contrastRatio: 12 },
        }),
      },
      {
        label: 'Sticker with a lower MRP beside the printed one',
        rule: 'LG-19',
        verdict: 'pass',
        facts: exampleLabel({}, { source: 'photo', stickers: 'lowers-mrp' }),
      },
      {
        label: 'Sticker with a new MRP over the printed one',
        rule: 'LG-19',
        verdict: 'fail',
        facts: exampleLabel({}, { source: 'photo', stickers: 'changes-details' }),
      },
    ],
    note: 'Alcohol, bidi and some gas cylinders follow other price rules. LabelGauge does not cover them.',
  },
  {
    slug: 'consumer-care',
    name: 'Consumer care',
    title: 'Consumer care details on a pack',
    description:
      'The four consumer care details every Indian pack needs, the mistake that fails most often, and the exact rule.',
    answer:
      'Every pack needs a name, address, telephone number and email address for complaints. The email has been required since 2016.',
    points: [
      'Give all four: a person or office, a postal address, a phone number and an email address.',
      'A website or a contact form does not replace the email address.',
      'The letters must meet the minimum size, even on food and cosmetics.',
      'Electronic products may put the name and address in a QR code, but not the phone and email.',
    ],
    rules: ['LG-11'],
    examples: [
      {
        label: 'Name, address, phone and email',
        rule: 'LG-11',
        verdict: 'pass',
        facts: exampleLabel(),
      },
      {
        label: 'Name, address and phone, no email',
        rule: 'LG-11',
        verdict: 'fail',
        facts: exampleLabel({ consumerCare: { ...care, phone: '1800 000 4567', email: '' } }),
      },
    ],
  },
  {
    slug: 'maker-name-and-address',
    name: 'Maker and importer',
    title: 'Maker, packer or importer on a label',
    description:
      'Whose name and address an Indian pack must show, what a complete address needs, and what imports must add.',
    answer:
      'Show the name and complete address of the maker. If someone else packs the goods, show both. For imports, show the importer and the country of origin.',
    points: [
      'A complete address has the street, city, State and 6-digit PIN code.',
      'Use the real company name, not only the brand.',
      'Imported goods need the country of origin and an importer in India.',
    ],
    rules: ['LG-01', 'LG-02'],
    examples: [
      {
        label: '14 Residency Road, Bengaluru, Karnataka 560025',
        rule: 'LG-01',
        verdict: 'pass',
        facts: exampleLabel(),
      },
      {
        label: 'Residency Road, Bengaluru',
        rule: 'LG-01',
        verdict: 'fail',
        facts: exampleLabel({
          maker: { name: 'Vashmo Home Care Pvt. Ltd.', address: 'Residency Road, Bengaluru' },
        }),
      },
      {
        label: 'Imported, with no country of origin',
        rule: 'LG-02',
        verdict: 'fail',
        facts: exampleLabel({}, { product: { imported: true } }),
      },
    ],
    note: 'Food safety law sets the name and address rules for food. Check those separately.',
  },
  {
    slug: 'date-of-manufacture',
    name: 'Date of manufacture',
    title: 'Date of manufacture on a pack label',
    description:
      'Which date an Indian pack must show, when next month is allowed, and which products need a best before date.',
    answer:
      'Show the month and year the goods were made, in words or numbers. “11/2026” and “November 2026” are both fine.',
    points: [
      'Since October 2022 the date must be the month of manufacture. The packing or import month no longer replaces it.',
      'If printed packaging for this month runs out, packaging marked for next month may be used.',
      'Incense sticks do not need this date.',
      'Food and cosmetics follow their own laws for dates.',
      'Other goods that can become unfit to eat, drink or chew also need a best before date, with the day, month and year.',
    ],
    rules: ['LG-08', 'LG-21'],
    examples: [
      {
        label: 'Made 11/2026, packed December 2026',
        rule: 'LG-08',
        verdict: 'pass',
        facts: exampleLabel(),
      },
      {
        label: 'Made 03/2027, packed December 2026',
        rule: 'LG-08',
        verdict: 'fail',
        facts: exampleLabel({ madeOn: { month: 3, year: 2027 } }),
      },
      {
        label: 'Made 01/2027, packed December 2026',
        rule: 'LG-08',
        verdict: 'review',
        facts: exampleLabel({ madeOn: { month: 1, year: 2027 } }),
      },
      {
        label: 'Goods that go off, “Best before 12/11/2027”',
        rule: 'LG-21',
        verdict: 'pass',
        facts: exampleLabel(
          { bestBefore: { text: 'Best before 12/11/2027' } },
          { product: { goesOff: true } },
        ),
      },
      {
        label: 'Goods that go off, “Best before 24 months from manufacture”',
        rule: 'LG-21',
        verdict: 'review',
        facts: exampleLabel(
          { bestBefore: { text: 'Best before 24 months from manufacture' } },
          { product: { goesOff: true } },
        ),
      },
    ],
    note: 'The rule asks for the full best before date. When only a month or a number of months is shown, we ask you to review it instead of failing it.',
  },
  {
    slug: 'dimensions',
    name: 'Dimensions',
    title: 'When a pack must show dimensions',
    description:
      'Which products must show their size on the pack in India, from towels and sarees to foil, tissues, bags and boxes, with the rule.',
    answer:
      'Print the finished size when buyers need it to choose, such as “90 cm × 150 cm” on a towel. Use centimetres, metres or millimetres.',
    points: [
      'Bed sheets, dhotis, sarees, napkins, pillow covers, towels and table cloths need the number of pieces and the finished size.',
      'Foil, tissues and waxed or toilet paper need the number of usable sheets and the size of each sheet.',
      'Bags, boxes, cups and pans sold as containers need the number and their size: length, width and depth, or diameter and depth.',
      'If the pieces differ, give the size of each one.',
      'Electronic products may give the size in a QR code.',
    ],
    rules: ['LG-20'],
    examples: [
      {
        label: 'Towel, 1 piece, 70 cm × 140 cm',
        rule: 'LG-20',
        verdict: 'pass',
        facts: exampleLabel(
          { dimensions: { text: '70 cm × 140 cm' } },
          { product: { sizeMatters: true } },
        ),
      },
      {
        label: 'Bed sheet, “King size”',
        rule: 'LG-20',
        verdict: 'fail',
        facts: exampleLabel(
          { dimensions: { text: 'King size' } },
          { product: { sizeMatters: true } },
        ),
      },
      {
        label: 'Bed sheet, 90 × 100 inches only',
        rule: 'LG-20',
        verdict: 'review',
        facts: exampleLabel(
          { dimensions: { text: '90 × 100 inches' } },
          { product: { sizeMatters: true } },
        ),
      },
    ],
    note: 'LabelGauge asks whether buyers need the size, because a label cannot show that by itself. It does not count the pieces or check a mark on each piece.',
  },
  {
    slug: 'where-details-go',
    name: 'Where details go',
    title: 'Where to print the details on a pack',
    description:
      'Which side of an Indian pack must show the MRP, net quantity and other details, and when they may be in two places, with the rule.',
    answer:
      'Print every required detail on the main panel, together in one place. Details that are printed later, such as the MRP and date, may be together in a second place.',
    points: [
      'The main panel is the whole surface where the required details are.',
      'One group can hold what is printed with the pack, and one other group what is added on the packing line.',
      'Details spread over several sides do not meet the rule.',
      'A sticker must not hide or change a detail. It may only lower the MRP. An importer may add a label with the details.',
      'Write the details in English, or in Hindi in Devanagari. You can add other languages.',
    ],
    rules: ['LG-18', 'LG-16', 'LG-19'],
    examples: [
      {
        label: 'All details in one block on the back',
        rule: 'LG-18',
        verdict: 'pass',
        facts: exampleLabel(),
      },
      {
        label: 'MRP and date stamped on the cap, the rest on the label',
        rule: 'LG-18',
        verdict: 'pass',
        facts: exampleLabel({}, { placement: 'printed-later-apart' }),
      },
      {
        label: 'Maker on one side, net quantity on another, care details on the base',
        rule: 'LG-18',
        verdict: 'fail',
        facts: exampleLabel({}, { placement: 'spread' }),
      },
    ],
    note: 'LabelGauge works out the places from a PDF when it can, and always asks you to confirm.',
  },
  {
    slug: 'online-listings',
    name: 'Online listings',
    title: 'What an online listing must show',
    description:
      'The pack details that shopping sites in India must show before you buy, what they may leave out, and how listings are checked.',
    answer:
      'A product page must show the maker or importer, product name, net quantity and MRP, and the country of origin for imports. Dimensions too, where buyers need them. Only the month and year may be left out.',
    points: [
      'The details must be on the page where the buyer decides, not only on the pack.',
      'The marketplace has to show them. The seller answers for whether they are right.',
      'The rule for listings does not name the unit price or the consumer care details. The pack still needs both.',
      'Letter size and place are rules for packs, so they are not checked on a listing.',
    ],
    rules: ['LG-01', 'LG-02', 'LG-03', 'LG-04', 'LG-09', 'LG-20'],
    examples: [
      {
        label: 'Page with maker, name, quantity and MRP',
        rule: 'LG-09',
        verdict: 'pass',
        facts: exampleLabel({}, { source: 'listing', placement: null }),
      },
      {
        label: 'Page without the MRP',
        rule: 'LG-09',
        verdict: 'fail',
        facts: exampleLabel({}, { source: 'listing', placement: null, missing: ['mrp'] }),
      },
      {
        label: 'Imported product with no country of origin',
        rule: 'LG-02',
        verdict: 'fail',
        facts: exampleLabel(
          {
            importer: { name: 'Sona Traders', address: '2 Dock Road, Mumbai, Maharashtra 400001' },
          },
          { source: 'listing', placement: null, product: { imported: true } },
        ),
      },
    ],
    note: 'Rule 6(10) sets this out. When a detail is there but written in a way that would fail on a pack, we ask you to review it instead.',
  },
  {
    slug: 'cosmetics-dot',
    name: 'Dot on cosmetics',
    title: 'Green, red or brown dot on cosmetics',
    description:
      'The dot on soap, shampoo and cosmetics became optional in India on 21 September 2026. What changed, and what to do now.',
    answer:
      'The dot is optional for packs made from 21 September 2026. Before that date, soap, shampoo, toothpaste and other cosmetics had to show one.',
    points: [
      'If you still show it, use green for vegetarian origin and red or brown for non-vegetarian origin.',
      'Put it at the top of the main panel.',
      'This is not the food symbol. Food has its own rules.',
    ],
    rules: ['LG-17'],
    examples: [
      {
        label: 'Shampoo packed on 20 September 2026, no dot',
        rule: 'LG-17',
        verdict: 'fail',
        facts: cosmetic(),
        packedOn: '2026-09-20',
      },
      {
        label: 'Shampoo packed on 20 September 2026, green dot',
        rule: 'LG-17',
        verdict: 'pass',
        facts: cosmetic('green'),
        packedOn: '2026-09-20',
      },
    ],
  },
];

/** What the checker itself says about an example, so a guide can never disagree with it. */
export function resultOfExample({
  facts,
  rule,
  packedOn = EXAMPLE_PACKED_ON,
}: GuideExample): Finding {
  const result = checkLabel(facts, packedOn);
  const findings =
    result.status === 'checked' ? result.findings.filter(({ ruleId }) => ruleId === rule) : [];
  const finding =
    (['fail', 'review'] as const)
      .map((verdict) => findings.find((item) => item.verdict === verdict))
      .find(Boolean) ?? findings[0];
  if (!finding) throw new Error(`${rule} gives no result for this example`);
  return finding;
}
