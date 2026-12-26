import { describe, expect, it } from 'vitest';
import { findDetails, type LabelLine } from '../../src/core/fields';

/** Lines of 3 mm text, 5 mm apart, starting at 10 mm or at the given place. */
function label(...rows: (string | [text: string, x: number, y?: number])[]): LabelLine[] {
  return rows.map((row, i) => {
    const [text, x, y] = typeof row === 'string' ? [row, 10] : row;
    return {
      text,
      page: 1,
      start: [x, y ?? 10 + i * 5],
      angle: 0,
      lengthMm: text.length * 1.5,
      sizeMm: 3,
    };
  });
}

/** Wordings and layouts that packs in Indian shops use. The companies are made up. */
describe('findDetails on layouts from real packs', () => {
  it('reads a company whose name is only initials', () => {
    const { maker } = findDetails(label('MFG. BY K.L.M.P., UNIT II,', 'HARIDWAR 249 403.'));
    expect(maker[0]?.value).toEqual({ name: 'K.L.M.P.', address: 'UNIT II, HARIDWAR 249 403' });
  });

  it('reads "Mfd. in India by"', () => {
    const lines = label(
      'Mfd. in India by: Tarana India Ltd., Plot 4,',
      'Sonitpur - 784 105, Assam.',
    );
    expect(findDetails(lines).maker[0]?.value).toMatchObject({ name: 'Tarana India Ltd.' });
  });

  it.each([
    'MANUFACTURED BY: Read the first character of the batch & refer to the address A) ',
    'MANUFACTURED BY (SEE CODE ON TOP) T) ',
    'Manufactured by: see first letter of batch no. for address. D2) ',
  ])('takes the first of several factories after "%s"', (lead) => {
    const lines = label(`${lead}Tarana Crafts Ltd., 1/106,`, 'Kalahasti Road, Tada - 524 401.');
    expect(findDetails(lines).maker[0]?.value).toEqual({
      name: 'Tarana Crafts Ltd.',
      address: '1/106, Kalahasti Road, Tada - 524 401',
    });
  });

  it('suggests a company with an address when the caption before it was not readable', () => {
    const { maker } = findDetails(
      label('pid. in lndiaby Tarana India Ltd., Balipara,', 'Sonitpur - 784 105, Assam.'),
    );
    expect(maker).toHaveLength(1);
    expect(maker[0]).toMatchObject({ value: { name: 'Tarana India Ltd.' }, isGuess: true });
    expect(maker[0]?.value.address).toContain('784 105');
  });

  it('does not suggest a company without an address, or next to a captioned one', () => {
    expect(findDetails(label('A trademark of Tarana India Ltd.', 'Tasty!')).maker).toEqual([]);
    const { maker, packer } = findDetails(
      label('Packed by: Kaveri Foods Ltd., Pune 411001', '', 'Tarana India Ltd., Assam 784105'),
    );
    expect([maker.length, packer.length]).toEqual([0, 1]);
  });

  it('reads an amount that is centred below its caption', () => {
    const found = findDetails(label(['NET WT. WHEN PACKED', 20, 10], ['300 g', 31, 18]));
    expect(found.netQuantity[0]).toMatchObject({ value: { amountMilli: 300_000 }, isGuess: false });
    const beside = findDetails(label('NET VOL.', 'WHEN PACKED: 200 ml'));
    expect(beside.netQuantity[0]).toMatchObject({ value: { amountMilli: 200_000 } });
  });

  it('suggests an amount on a line of its own, with another amount after it', () => {
    const [amount] = findDetails(label('625 ml (385 g)')).netQuantity;
    expect(amount).toMatchObject({
      value: { amountMilli: 625_000, kind: 'volume' },
      isGuess: true,
    });
  });

  it('suggests a price, a unit price and a date that are stamped away from their captions', () => {
    const { mrp, unitPrice, madeOn } = findDetails(
      label(
        'MRP ₹ (INCL. OF ALL TAXES), USP, MFD. & USE BEFORE: SEE BELOW',
        ['₹520/-, ₹2.60/ml', 80, 60],
        ['08/25 B019 07/27', 80, 65],
      ),
    );
    expect(mrp[0]).toMatchObject({
      value: { paise: 52_000, saysInclusiveOfAllTaxes: true },
      isGuess: true,
    });
    expect(unitPrice[0]).toMatchObject({ value: { paise: 260, per: 'ml' }, isGuess: true });
    expect(madeOn[0]).toMatchObject({ value: { month: 8, year: 2025 }, isGuess: true });
  });

  it('suggests a stamped price without a currency sign', () => {
    const { mrp, unitPrice } = findDetails(label('225.00', '0.90/ml+50ml Free'));
    expect(mrp[0]).toMatchObject({ value: { paise: 22_500 }, isGuess: true });
    expect(unitPrice[0]).toMatchObject({ value: { paise: 90, per: 'ml' }, isGuess: true });
  });

  it('takes the earliest stamped date for the date of making', () => {
    const dateOf = (...texts: string[]) => findDetails(label(...texts)).madeOn[0]?.value;
    expect(dateOf('01/27', '08/25')).toMatchObject({ month: 8, year: 2025 });
    expect(dateOf('11/26', '02/26')).toMatchObject({ month: 2, year: 2026 });
    expect(dateOf('B 14/26')).toBeUndefined();
  });

  it('repairs an email address whose last full stop was not read', () => {
    const [care] = findDetails(label('E-MAIL cares@tarana-crafts com')).consumerCare;
    expect(care).toMatchObject({ value: { email: 'cares@tarana-crafts.com' }, isGuess: true });
  });

  it('does not join an email address with a phone number far away', () => {
    const [care] = findDetails(
      label('cares@tarana.example.com', ['Toll free 1800-103-1644', 10, 200]),
    ).consumerCare;
    expect(care?.value).toMatchObject({ email: 'cares@tarana.example.com', phone: '' });
  });

  it('takes the nearest line when several are centred below a caption', () => {
    const { netQuantity } = findDetails(
      label(['NET WT. WHEN PACKED', 20, 10], ['75 g', 31, 19], ['300 g', 31, 16]),
    );
    expect(netQuantity[0]).toMatchObject({ value: { amountMilli: 300_000 }, isGuess: false });
  });

  it('does not take licence numbers, percentages or offers for a price or date', () => {
    const { mrp, madeOn } = findDetails(
      label(
        'HR/GUR/MD42/2026/000040',
        'M-C-64M/2022',
        'Lic. No. R-19/2024',
        'Save ₹20',
        'Oil 93.37%',
        '93.37%',
        '1800-10-22-221',
      ),
    );
    expect(mrp).toEqual([]);
    expect(madeOn).toEqual([]);
  });

  it('does not suggest anything when a caption gives the answer', () => {
    const { mrp, madeOn, consumerCare } = findDetails(
      label(
        'MRP ₹50.00 (incl. of all taxes)',
        'Mfg. Date: 04/2026   Use before: 04/2027',
        'Customer care: 1800-200-3000, care@tarana.example.com',
        'Combo ₹90.00',
      ),
    );
    expect([mrp.length, madeOn.length, consumerCare.length]).toEqual([1, 1, 1]);
  });

  it.each([
    [
      [
        'TARANA CARES: CALL OR WRITE',
        'E-MAIL: cares@tarana.example.com',
        'TOLL FREE 1800-103-1644',
      ],
    ],
    [
      [
        'LEVELCARE-QUERY / FEEDBACK, TOLL FREE: 1800-103-1644,',
        'PO BOX 14, cares@tarana.example.com',
      ],
    ],
    [['LEVELCARE-QUERY, TOLL FREE:', '1800-103-1644,', 'cares@tarana.example.com']],
    [['TEL: 1800-103-1644 | EMAIL: cares@tarana.example.com']],
  ])('finds a phone number and email address in %j', (texts) => {
    const [care] = findDetails(label(...texts)).consumerCare;
    expect(care?.value).toMatchObject({
      phone: '1800-103-1644',
      email: 'cares@tarana.example.com',
    });
  });

  it.each([
    [['PEARL BATHING BAR. MADE IN INDIA. MKTD. BY TARANA'], 'PEARL BATHING BAR'],
    [['Skin Lotion. INGREDIENTS: Aqua'], 'Skin Lotion'],
    [['Made with Natural Oils', '98% pure', 'bathing bar', 'TARANA BATHING BAR.'], 'bathing bar'],
    [['Made from bamboo for a soft and gentle wash', 'medix', 'BODY WASH'], 'BODY WASH'],
    [
      ['KEEPS HAIR DAMAGE FREE', 'ALMOND HAIR OIL', 'dry hair & hairfall. Our Hair Oil is'],
      'ALMOND HAIR OIL',
    ],
  ])('suggests what the product is from %j', (texts, expected) => {
    const [name] = findDetails(label(...texts)).commonName;
    expect(name).toMatchObject({ value: { text: expected }, isGuess: true });
  });

  it('reads an address that is centred below its caption', () => {
    const centred = (text: string, y: number): [string, number, number] => [
      text,
      60 - text.length * 0.75,
      y,
    ];
    const { maker } = findDetails(
      label(
        centred('MANUFACTURED BY:', 10),
        centred('Tarana Hygiene Private Limited,', 14),
        centred('Gandhra Mod, Delhi Road,', 18),
        centred('Rohtak - 124 501, Haryana', 22),
      ),
    );
    expect(maker[0]?.value).toEqual({
      name: 'Tarana Hygiene Private Limited',
      address: 'Gandhra Mod, Delhi Road, Rohtak - 124 501, Haryana',
    });
  });

  it('follows an address that starts to the left of its caption', () => {
    const { maker } = findDetails(
      label(
        ['MANUFACTURED BY:', 48, 10],
        ['Tarana Hygiene Private Ltd,', 43, 14],
        ['Gandhra Mod, Delhi Road, Isamila, Sampla,', 43, 18],
        ['Rohtak - 124 501', 43, 22],
      ),
    );
    expect(maker[0]?.value.address).toMatch(/^Gandhra Mod.*124 501$/);
  });

  it('reads the line with the PIN code when it is set smaller', () => {
    const lines = label('Mfd. by: Tarana India Ltd., Balipara,', 'Sonitpur - 784 105, Assam.');
    const smaller = lines.map((line, i) => (i === 1 ? { ...line, sizeMm: 2 } : line));
    expect(findDetails(smaller).maker[0]?.value.address).toContain('784 105');
  });

  it('prefers an amount with a unit to a lone number near the caption', () => {
    const { netQuantity } = findDetails(
      label(['NET VOL.', 10, 10], ['8', 40, 11], ['200 ml', 60, 30]),
    );
    expect(netQuantity[0]).toMatchObject({ value: { amountMilli: 200_000 }, isGuess: true });
    const alone = findDetails(label('Net Quantity: 250')).netQuantity;
    expect(alone[0]).toMatchObject({ value: { unitShown: 'other' }, isGuess: false });
  });

  it('reads "Weight 300g" as the quantity at the start of a line only', () => {
    const amounts = (text: string) => findDetails(label(text)).netQuantity;
    expect(amounts('WEIGHT 300g M.R.P. (INCLUSIVE OF')).toMatchObject([
      { value: { amountMilli: 300_000 } },
    ]);
    expect(amounts('Holds a weight 5 kg')).toEqual([]);
  });

  it('takes "520/-" for a price without a rupee sign, and the price per unit after it', () => {
    const { mrp, unitPrice } = findDetails(label('AA*520/-,2.60/ml'));
    expect(mrp[0]).toMatchObject({ value: { paise: 52_000 }, isGuess: true });
    expect(unitPrice[0]).toMatchObject({ value: { paise: 260, per: 'ml' }, isGuess: true });
  });

  it('takes a lone number for the price only when it fits the price per unit', () => {
    const pricesFor = (number: string) =>
      findDetails(label('Net 200 ml', '200 ml', '1.75/ml', number)).mrp;
    expect(pricesFor('350')).toMatchObject([{ value: { paise: 35_000 }, isGuess: true }]);
    expect(pricesFor('360')).toEqual([]);
    expect(findDetails(label('200 ml', '350')).mrp).toEqual([]);
  });

  it('suggests the price that fits the price per unit first', () => {
    const { mrp } = findDetails(label('500 g', '₹0.20/g', '₹80.00', '₹100.00'));
    expect(mrp.map(({ value }) => value.paise)).toEqual([10_000, 8_000]);
  });

  it('knows a mobile number by its country code', () => {
    const { consumerCare } = findDetails(
      label('Executive at the address n91 9800000001', 'Email Id: cares@tarana.example.com'),
    );
    expect(consumerCare[0]?.value).toMatchObject({ phone: '91 9800000001' });
  });

  it('suggests a product name that the text repeats', () => {
    const { commonName } = findDetails(
      label(
        ['Rinse with water', 10, 100],
        'What makes Tarana Smooth & Shine Shampoo special?',
        'Tarana Smooth & Shine Shampoo contains some of the',
      ),
    );
    expect(commonName[0]).toMatchObject({
      value: { text: 'Tarana Smooth & Shine Shampoo' },
      isGuess: true,
    });
  });
});
