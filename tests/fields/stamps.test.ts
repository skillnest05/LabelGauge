import { describe, expect, it } from 'vitest';
import { findDetails, type LabelLine } from '../../src/core/fields';

/** Lines of 3 mm text, 5 mm apart, starting at 10 mm or at the given place. */
function label(...rows: (string | [text: string, x: number, y?: number, size?: number])[]) {
  return rows.map((row, i): LabelLine => {
    const [text, x, y, size] = typeof row === 'string' ? [row, 10] : row;
    return {
      text,
      page: 1,
      start: [x, y ?? 10 + i * 5],
      angle: 0,
      lengthMm: text.length * 1.5,
      sizeMm: size ?? 3,
    };
  });
}

/** How prices, dates and names are stamped and read on photos of packs. The companies are made up. */
describe('prices that prove each other', () => {
  it('finds a price and a price per unit that fit the quantity', () => {
    const { mrp, unitPrice } = findDetails(
      label('Net Quantity: 500 ml', '420.00 295.00', '0.59/M'),
    );
    expect(mrp).toMatchObject([{ value: { paise: 29_500 }, isGuess: true }]);
    expect(unitPrice[0]).toMatchObject({ value: { paise: 59, per: 'ml' }, isGuess: true });
  });

  it('reads two prices with a dot between them, and a rupee sign read as a 2', () => {
    const dot = findDetails(label('Net Content: 100 ml', '190.00.1.90/ml'));
    expect([dot.mrp[0]?.value.paise, dot.unitPrice[0]?.value.paise]).toEqual([19_000, 190]);
    const sign = findDetails(label('Net Qty.: 500 ml', '240.00', '20.48/ml'));
    expect([sign.mrp[0]?.value.paise, sign.unitPrice[0]?.value.paise]).toEqual([24_000, 48]);
  });

  it('proves nothing with one piece, or when two pairs fit', () => {
    expect(findDetails(label('Net Quantity: 1 N', '99.00 99.00')).unitPrice).toEqual([]);
    const two = label('Net Quantity: 100 g', '50.00 0.50', '70.00 0.70');
    expect(findDetails(two).unitPrice).toEqual([]);
  });
});

describe('stamped prices', () => {
  it.each([
    ['MRP: 135;@USP 0.54/ml', 13_500, false],
    ['MRP (Incl. of all taxes): Rs. 429/pc', 42_900, true],
    // The stroke of "36/-" looks like a 7.
    ['MRP: 367-', 3_600, true],
    ['675.00,KT0317', 67_500, true],
    ['149 (Inclusive of all taxes)', 14_900, true],
  ])('reads "%s"', (text, paise, isGuess) => {
    expect(findDetails(label(text)).mrp[0]).toMatchObject({ value: { paise }, isGuess });
  });

  it.each([
    ['Unit Sale Price: 10.00 FOR 1 U', 1_000, 'piece'],
    ['USP: Rs. 1.03/MI', 103, 'ml'],
  ])('reads "%s" as a price per unit', (text, paise, per) => {
    expect(findDetails(label(text)).unitPrice[0]?.value).toEqual({ paise, per });
  });

  it('reads a caption that is a little misread', () => {
    const { mrp } = findDetails(label('Max. Retall Price: Rs. 999.00'));
    expect(mrp[0]?.value.paise).toBe(99_900);
  });
});

describe('dates and contacts on photos', () => {
  it('does not take a price for a date', () => {
    expect(findDetails(label('MFD: 2.98')).madeOn).toEqual([]);
    expect(findDetails(label('MFD: 00/2026')).madeOn).toEqual([]);
  });

  it('cuts off a number or a State that runs into an email address', () => {
    const contact = label('Customer Care: +91 97699 94900consumer.care@tarana.example.com');
    expect(findDetails(contact).consumerCare[0]?.value.email).toBe(
      'consumer.care@tarana.example.com',
    );
    const state = label('Email: Pune-411001,MH.care@tarana.example.com');
    expect(findDetails(state).consumerCare[0]?.value.email).toBe('care@tarana.example.com');
  });

  it('reads a phone number that starts with 0091', () => {
    const { consumerCare } = findDetails(label('Customer Care No: 0091-9812345678'));
    expect(consumerCare[0]?.value.phone).toBe('0091-9812345678');
  });
});

describe('company names on photos', () => {
  it.each([
    'Manutactured by: ',
    'Mfd. UL by : ',
    'Mfd. by/On behalf of: ',
    'Manufactured by & consumer care details: ',
  ])('reads the maker after "%s"', (caption) => {
    const { maker } = findDetails(label(`${caption}Tarana Crafts Ltd., Plot 4, Pune - 411001`));
    expect(maker[0]?.value).toEqual({
      name: 'Tarana Crafts Ltd.',
      address: 'Plot 4, Pune - 411001',
    });
  });

  it('ends a name before its address, also without a comma', () => {
    const { maker } = findDetails(label('Mfd. by: Tarana (P) Ltd. Plot No. 22, Baddi - 173205'));
    expect(maker[0]?.value.name).toBe('Tarana (P) Ltd.');
  });

  it('goes on with a name on a smaller line', () => {
    const { maker } = findDetails(
      label('Mfd. by: Tarana Industries', ['Group Ltd., Pune - 411001', 10, 15, 2.3]),
    );
    expect(maker[0]?.value.name).toBe('Tarana Industries Group Ltd.');
  });

  it('asks about a name that seems to be cut after one word', () => {
    const { maker } = findDetails(label('Mfd. by: Tarana', 'Pharma, Plot 78,', 'Nashik - 422112'));
    expect(maker[0]).toMatchObject({ value: { name: 'Tarana Pharma' }, isGuess: true });
  });

  it('leaves out a letter of a logo in front of a name', () => {
    const { maker } = findDetails(label('Mfd. by: e tarana Crafts Ltd., Plot 4, Pune - 411001'));
    expect(maker[0]?.value.name).toBe('tarana Crafts Ltd.');
  });

  it('asks which factory it is when the batch number tells', () => {
    const { maker } = findDetails(
      label('For factory address, see second letter of batch no.', [
        'Mfd. by: Tarana Crafts Ltd., Plot 4, Pune - 411001',
        10,
        40,
      ]),
    );
    expect(maker[0]).toMatchObject({ value: { name: 'Tarana Crafts Ltd.' }, isGuess: true });
  });
});

describe('product names on photos', () => {
  it('prefers the generic name to a name with the brand', () => {
    const { commonName } = findDetails(
      label('Product Name: Tarana Velvet Glow', 'Generic Name: Foundation'),
    );
    expect(commonName[0]?.value.text).toBe('Foundation');
  });

  it.each([
    [['ANTI-HAIRFALL', 'SHAMPOO'], 'ANTI-HAIRFALL SHAMPOO'],
    [['(SHAMPOO - SURFACTANT BASED)'], 'SHAMPOO'],
    [['Net Quantity: 1 N (1000 Staples)'], 'Staples'],
  ])('suggests a name from %j', (rows, text) => {
    expect(findDetails(label(...rows)).commonName[0]).toMatchObject({
      value: { text },
      isGuess: true,
    });
  });

  it.each(['detergent', 'our eco designed bottle', 'Apply this cream'])(
    'does not suggest "%s"',
    (text) => expect(findDetails(label('Tarana', text)).commonName[0]?.value.text).not.toBe(text),
  );

  it('counts sets and pairs', () => {
    expect(findDetails(label('QTY: 1 SET')).netQuantity[0]?.value).toMatchObject({
      kind: 'count',
      amountMilli: 1000,
    });
  });
});

describe('details that only some products need', () => {
  const datesIn = (...rows: Parameters<typeof label>) =>
    findDetails(label(...rows)).bestBefore.map(({ value }) => value.text);
  const sizesIn = (...rows: Parameters<typeof label>) =>
    findDetails(label(...rows)).dimensions.map(({ value, isGuess }) => [value.text, isGuess]);

  it.each([
    'Best Before: 12/11/2027',
    'Use by 12 Nov 2027',
    'Expiry Date: 03/2029',
    'Best before 24 months from manufacture',
    'Use Before: 36 Months From Mfd.',
    'Best before five years from the date of Mfg.',
  ])('reads "%s" with its caption', (text) => expect(datesIn(`${text} Keep dry`)).toEqual([text]));

  it('reads a best before date beside or below its caption', () => {
    expect(datesIn('Use before 36 months from', 'date of manufacturing.')).toEqual([
      'Use before 36 months from date of manufacturing.',
    ]);
    expect(datesIn(['Best Before', 10, 10], ['12/11/2027', 40, 10])).toEqual([
      'Best Before 12/11/2027',
    ]);
  });

  it('finds no date where the label only says where to look', () => {
    expect(datesIn('Best Before: See on top', 'Batch No. 12')).toEqual([]);
  });

  it('keeps each best before date once', () => {
    expect(datesIn('Use by 12/11/2027', 'Tarana', 'USE BY 12/11/2027')).toEqual([
      'Use by 12/11/2027',
    ]);
  });

  it.each([
    ['Size: 90 x 150 cm', '90 x 150 cm'],
    ['Product Dimensions: 14.78 cm × 7.39 cm × 1.53 cm', '14.78 cm × 7.39 cm × 1.53 cm'],
    ['Size (LxW): 30 cm (L) x 20 cm (W) Made in India', '30 cm (L) x 20 cm (W)'],
    ['Length: 5 m', '5 m'],
  ])('reads the size in "%s"', (text, size) => expect(sizesIn(text)).toEqual([[size, false]]));

  it('reads a size beside its caption, and asks about one without a caption', () => {
    expect(sizesIn(['Dimensions', 10, 10], ['70 x 140 cm', 40, 10])).toEqual([
      ['70 x 140 cm', false],
    ]);
    expect(sizesIn('Tarana scrub 7.5 cm x 7.5 cm')).toEqual([['7.5 cm x 7.5 cm', true]]);
  });

  it.each(['Size: Large', 'Combo 2 x 100 g', 'Speaker Size 10 mm', 'Pack of 3 x 4'])(
    'finds no size in "%s"',
    (text) => expect(sizesIn(text)).toEqual([]),
  );
});

describe('details that run together on a pack', () => {
  it('does not take a code or a misread date for the price', () => {
    expect(findDetails(label('MRP 05126')).mrp).toEqual([]);
    expect(findDetails(label('MRP . 210 Incl.of all taxes.')).mrp[0]?.value.paise).toBe(21_000);
  });

  it('takes the first of two dates, and a date joined to a batch number', () => {
    const range = findDetails(label('B442601007', '07/2026-06/2029'));
    expect(range.madeOn[0]).toMatchObject({ value: { month: 7, year: 2026 }, isGuess: true });
    const signs = findDetails(label('#05/26B019', '@04/28'));
    expect(signs.madeOn[0]).toMatchObject({ value: { month: 5, year: 2026 }, isGuess: true });
  });

  it('reads a price per unit joined to its caption', () => {
    expect(findDetails(label('USP2.79/ml')).unitPrice[0]?.value).toEqual({ paise: 279, per: 'ml' });
  });

  it.each([
    ['Consumer Care: (022) 62480000care@tarana.example', 'care@tarana.example'],
    ['Customer Care E-mail : in-care.desk @ tarana.example', 'in-care.desk@tarana.example'],
  ])('reads the email address in "%s"', (text, email) => {
    expect(findDetails(label(text)).consumerCare[0]?.value.email).toBe(email);
  });

  it('starts the address after "Ltd." when no comma does', () => {
    const { maker } = findDetails(
      label('Manufactured by: Tarana Crafts Pyt. Ltd. Jalan', 'Industrial Complex, Howrah-711411'),
    );
    expect(maker[0]?.value).toEqual({
      name: 'Tarana Crafts Pvt. Ltd.',
      address: 'Jalan Industrial Complex, Howrah-711411',
    });
  });

  it('goes on with an address after a comma, also when the next line looks smaller', () => {
    const { maker } = findDetails(
      label(
        ['Mfd by: Tarana Brands Ltd, No. 5, 50 Bonham Strand,', 10, 10, 4.1],
        ['Sheung Wan, Hong Kong', 10, 15, 3.1],
      ),
    );
    expect(maker[0]?.value.address).toBe('No. 5, 50 Bonham Strand, Sheung Wan, Hong Kong');
  });

  it('knows a misread "Net Quantity"', () => {
    const { netQuantity } = findDetails(label('Net Quantty: 700 ml'));
    expect(netQuantity[0]).toMatchObject({ value: { amountMilli: 700_000 }, isGuess: false });
  });

  it.each([
    ['MADE IN P.R.C.', 'P.R.C.'],
    ['Made in U.K. for Tarana Crafts', 'U.K. for Tarana Crafts'],
    ['Country of origin: U.S.A', 'U.S.A'],
    ['Made in India. Store in a dry place.', 'India'],
    ['Product of Thailand.', 'Thailand'],
  ])('reads the whole country in "%s"', (text, country) => {
    expect(findDetails(label(text)).countryOfOrigin[0]?.value.text).toBe(country);
  });
});
