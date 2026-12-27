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

  it('asks which address is right when one maker has several numbered ones', () => {
    const lines = label(
      'Manufactured & Marketed By:',
      'Tarana Crafts Private Limited',
      '01) At Plot No.10-11, Sector-3, Tada - 524 401',
      '13) At Plot No.111, Sonitpur - 784 105',
    );
    expect(findDetails(lines).maker[0]).toMatchObject({
      value: {
        name: 'Tarana Crafts Private Limited',
        address: 'At Plot No.10-11, Sector-3, Tada - 524 401',
      },
      isGuess: true,
    });
  });

  it('asks about a price with a space in it, which could be two numbers', () => {
    const { mrp } = findDetails(label('MRP Rs. 2 499 (inclusive of all taxes)'));
    expect(mrp[0]).toMatchObject({ value: { paise: 249_900 }, isGuess: true });
    expect(findDetails(label('MRP Rs. 2499')).mrp[0]?.isGuess).toBe(false);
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

  describe('when a curved pack moves the values away from their captions', () => {
    const captions = [
      'LOT NO.',
      'MFG. DATE',
      'EXP. DATE',
      'MRP (Inclusive of all taxes)',
      'UNIT SALE PRICE Per g',
      'NET WEIGHT',
    ];
    const values = ['051425', '14 May 25', '13 Nov 25', '45.00', '0.75/g', '60 g'];
    const pack = (shift: number) =>
      label(
        ...captions.map((text, i): [string, number, number] => [text, 10, 10 + i * 4]),
        ...values.map((text, i): [string, number, number] => [text, 60, 10 + i * 4 + shift]),
      );

    it.each([-2.5, 2.5])('matches the columns as a whole at %d mm, and asks', (shift) => {
      const { madeOn, mrp, unitPrice, netQuantity } = findDetails(pack(shift));
      expect(madeOn[0]).toMatchObject({ value: { month: 5, year: 2025 }, isGuess: true });
      expect(mrp[0]).toMatchObject({ value: { paise: 4_500 }, isGuess: true });
      expect(unitPrice[0]).toMatchObject({ value: { paise: 75, per: 'g' }, isGuess: true });
      expect(netQuantity[0]).toMatchObject({ value: { amountMilli: 60_000 }, isGuess: true });
    });

    it('does not ask when the columns are level', () => {
      const { madeOn, mrp } = findDetails(pack(0));
      expect(madeOn[0]).toMatchObject({ value: { month: 5, year: 2025 }, isGuess: false });
      expect(mrp[0]).toMatchObject({ value: { paise: 4_500 }, isGuess: false });
    });

    it('asks about a date that is between two captions', () => {
      const dateFor = (y: number) =>
        findDetails(label(['MFG. DATE', 10, 10], ['EXP. DATE', 10, 14], ['13 Nov 25', 60, y]))
          .madeOn[0];
      expect(dateFor(11.7)).toMatchObject({ value: { month: 11, year: 2025 }, isGuess: true });
      expect(dateFor(10.3)).toMatchObject({ value: { month: 11, year: 2025 }, isGuess: false });
    });

    it('does not take a number from a nutrition table for a date', () => {
      const { madeOn } = findDetails(
        label(
          ['Net weight:', 10, 10],
          ['Mfg. date:', 10, 14],
          ['200 g', 60, 12],
          ['9.57 g', 60, 16],
          ['Mfg. date: 9.57 g', 10, 50],
        ),
      );
      expect(madeOn).toEqual([]);
    });

    it('never gives a later date for the date of making without asking', () => {
      const { madeOn } = findDetails(
        label(['MFG. DATE', 10, 10], ['13 Nov 25', 60, 10], ['14 May 25', 60, 30]),
      );
      expect(madeOn).toMatchObject([
        { value: { month: 5, year: 2025 }, isGuess: true },
        { value: { month: 11, year: 2025 }, isGuess: true },
      ]);
    });
  });

  it('does not take the numbers of a nutrition table for the price or the quantity', () => {
    const table = ['9.31 g', '45.85 g', '10.80 g', '0.06', '10.80', '23.00'].map(
      (text, i): [string, number, number] => [text, 80, 10 + i * 4],
    );
    const { mrp, netQuantity } = findDetails(label(...table));
    expect([mrp, netQuantity]).toEqual([[], []]);
  });

  it.each(['325.00/(0.72/g)', '325.00 (0.72/g)', '325.00/(₹0.72 per g)'])(
    'reads a stamped price with its price per unit in "%s"',
    (text) => {
      const { mrp, unitPrice } = findDetails(label(text));
      expect(mrp[0]).toMatchObject({ value: { paise: 32_500 }, isGuess: true });
      expect(unitPrice[0]).toMatchObject({ value: { paise: 72, per: 'g' }, isGuess: true });
    },
  );

  it('suggests a price before the caption of another detail', () => {
    const { mrp, unitPrice } = findDetails(label('Rs.275; USP Rs.2.50/g'));
    expect(mrp[0]).toMatchObject({ value: { paise: 27_500 }, isGuess: true });
    expect(unitPrice[0]).toMatchObject({ value: { paise: 250, per: 'g' } });
  });

  it.each(['24 MAR 25/UJ25083', '31.DEC.25/24.MAR.25', '31 DEC 2025 24 MAR 2025'])(
    'suggests a stamped date with the name of the month in "%s"',
    (text) => {
      const [date] = findDetails(label(text)).madeOn;
      expect(date).toMatchObject({ value: { month: 3, year: 2025 }, isGuess: true });
    },
  );

  it('does not take the time that a camera prints on a photo for a date', () => {
    expect(findDetails(label('15 November 2026 at 15:35')).madeOn).toEqual([]);
  });

  it('does not take a cooking time for a date', () => {
    expect(findDetails(label('Cook for 10-12 min.', 'Use in 10-12 days')).madeOn).toEqual([]);
  });

  it('sees that taxes are included when the full stop was read as a comma', () => {
    const { mrp } = findDetails(
      label(['MRP.', 10], ['(INCL, OF', 10], ['ALL TAXES)', 10], '₹25.00'),
    );
    expect(mrp[0]?.value).toMatchObject({ saysInclusiveOfAllTaxes: true });
  });

  it('prefers a company with an address to a lone word beside the caption', () => {
    const { maker } = findDetails(
      label(
        ['MANUFACTURED BY:', 10, 10],
        ['NETCONTNTS', 60, 10],
        ['Tarana Foods, Betwa House,', 10, 14],
        ['Vill. Dholkhedi, Vidisha (MP)', 10, 18],
      ),
    );
    expect(maker[0]?.value.name).toBe('Tarana Foods');
  });

  it.each([
    'STORE IN A COOL, DRY PLACE.',
    'Store below 6C',
    'DIRECT SUNLIGHT.',
    'RECYCLABLE BOTTLE',
    '17 APR 27',
    'NUMBER:1800 345 1720',
    'NORTH LEVEL CROSSING ROAD',
    'Added Sugar',
    'the',
    'M-TRN/C/29.',
  ])('does not suggest "%s" as the name of the product', (text) => {
    // The line is large, because small text is not suggested at all.
    const lines = label('Tarana', 'made', 'with', 'care', text);
    const larger = lines.map((line, i) => (i === 4 ? { ...line, sizeMm: 9 } : line));
    expect(findDetails(larger).commonName[0]?.value.text).not.toBe(text);
  });

  it('suggests the largest line for the name only when it is much larger', () => {
    const nameFor = (sizeMm: number) =>
      findDetails(
        label('Finest quality', 'Loved by families', 'Tarana Delight').map((line, i) =>
          i === 2 ? { ...line, sizeMm } : line,
        ),
      ).commonName;
    expect(nameFor(9)[0]).toMatchObject({ isGuess: true });
    expect(nameFor(3.5)).toEqual([]);
  });

  it('takes the name of the product before a colon, not an ingredient', () => {
    const { commonName } = findDetails(
      label(
        'CRUNCHY PANEER NUGGETS: a favourite with everyone',
        'Breadcrumbs [Refined Wheat Flour (Maida), Salt],',
        'Batter [Refined Wheat Flour (Maida), Starch]',
      ),
    );
    expect(commonName[0]).toMatchObject({ value: { text: 'CRUNCHY PANEER NUGGETS' } });
  });

  it('knows a long toll-free number without spaces', () => {
    const [care] = findDetails(label('care@tarana.example.com', '1800103164444')).consumerCare;
    expect(care?.value).toMatchObject({ phone: '1800103164444' });
    expect(findDetails(label('18001031644441')).consumerCare).toEqual([]);
  });

  it('adds an email address that is set a little below the captioned contact, and asks', () => {
    const { consumerCare } = findDetails(
      label(
        ['CONSUMER CARE CELL:', 10, 10],
        ['PHONE NO.: 1800 103 1644', 10, 14],
        ['cares@tarana.example.com', 14, 25],
      ),
    );
    expect(consumerCare[0]).toMatchObject({
      value: { phone: '1800 103 1644', email: 'cares@tarana.example.com' },
      isGuess: true,
    });
  });

  it.each([
    'Pkg. Material Mfd. By: Tarana Films Ltd., Plot 4, Pune 411001',
    'Pkg. Mtrl. Mfd. By: Tarana Films Ltd., Plot 4, Pune 411001',
    'Packaging material manufactured by Tarana Films Ltd., Plot 4, Pune 411001',
  ])('does not take the company that made the wrapper for the maker in "%s"', (text) => {
    expect(findDetails(label(text)).maker).toEqual([]);
  });

  it('does not take the end of a seller for the maker', () => {
    const { maker } = findDetails(
      label('MARKETED BY: TARANA CONSUMER', 'PRODUCTS LIMITED,', 'PLOT 298, MUMBAI-400002'),
    );
    expect(maker).toEqual([]);
  });

  it('asks whether a stamped "g" was read as a 9', () => {
    const { mrp, unitPrice } = findDetails(label('Rs.20 : USP Rs.0.91/9'));
    expect(mrp[0]).toMatchObject({ value: { paise: 2_000 }, isGuess: true });
    expect(unitPrice[0]).toMatchObject({ value: { paise: 91, per: 'g' }, isGuess: true });
    expect(findDetails(label('Page 1.25/95')).unitPrice).toEqual([]);
  });

  it('reads a stamped price with a price per unit that has no unit', () => {
    const { mrp } = findDetails(label('20.00/(0.20)'));
    expect(mrp[0]).toMatchObject({ value: { paise: 2_000 }, isGuess: true });
  });

  it('follows an address when a line before the PIN code looks smaller', () => {
    const lines = label(
      'Manufactured by:',
      'TARANA INDIA LTD.,',
      'KIADB INDUSTRIAL AREA,',
      'NANJANGUD, MYSORE,',
      '(KARNATAKA)-571302',
    ).map((line, i) => (i === 3 ? { ...line, sizeMm: 2.2 } : line));
    expect(findDetails(lines).maker[0]?.value.address).toContain('571302');
  });

  it('reads the product, the quantity and the taxes on a pack with extra', () => {
    const { commonName, netQuantity, mrp } = findDetails(
      label('BISCUITS NET WEIG', '26 g + 3 g EXTRA*', 'MRP. (INCL., OF ALL TAXES) 10.00'),
    );
    expect(commonName[0]?.value).toEqual({ text: 'BISCUITS' });
    expect(netQuantity[0]).toMatchObject({ value: { amountMilli: 26_000 }, isGuess: true });
    expect(mrp[0]?.value).toMatchObject({ paise: 1_000, saysInclusiveOfAllTaxes: true });
  });

  it.each([
    'Blister case manufactured by: Tarana Blisters Co, Pune 411001',
    'Blister case manufacturer: Tarana Blisters Co, Pune 411001',
    'Carton mfd. by: Tarana Blisters Co, Pune 411001',
    'Bottle manufactured by Tarana Blisters Co, Pune 411001',
  ])('does not take the company that made the case for the maker in "%s"', (text) => {
    expect(findDetails(label(text)).maker).toEqual([]);
    const both = findDetails(label('Manufactured by: Betwa Balms, Amritsar-143001', '', text));
    expect(both.maker.map(({ value }) => value.name)).toEqual(['Betwa Balms']);
  });

  it('asks which one it is when two companies are named as the maker', () => {
    const { maker } = findDetails(
      label(
        'Manufactured by: Betwa Balms, Amritsar-143001',
        '',
        'Manufactured by: Tarana Ltd., Pune 411001',
      ),
    );
    expect(maker.map(({ isGuess }) => isGuess)).toEqual([true, true]);
  });

  it.each([
    'Read the last character of the batch no. & relate to address below. Mfd. by: C) ',
    'Manufactured by: BD) ',
    'MFG. BY: See first letter of batch no. A) ',
  ])('asks when the batch number says which factory it was, as in "%s"', (lead) => {
    const { maker } = findDetails(
      label(
        `${lead}Tarana India Ltd., Chakan,`,
        'Pune - 410 501. N) Betwa Ltd., Roorkee - 247 667.',
      ),
    );
    expect(maker[0]).toMatchObject({ value: { name: 'Tarana India Ltd.' }, isGuess: true });
    const { maker: only } = findDetails(label('Mfd. by: Tarana India Ltd., Pune - 410 501.'));
    expect(only[0]?.isGuess).toBe(false);
  });

  it('leaves "/For" out of the name of the maker, and stops before the contact', () => {
    const { maker } = findDetails(
      label(
        'MFD BY/FOR:',
        'Tarana Brands Ltd,No.5,17/F, 50',
        'Betwa Strand, Hong Kong.',
        'Reach our customer care executive',
      ),
    );
    expect(maker[0]?.value).toEqual({
      name: 'Tarana Brands Ltd',
      address: 'No.5,17/F, 50 Betwa Strand, Hong Kong',
    });
  });

  it('suggests the address after "Manufactured at", and asks for the name', () => {
    const { maker } = findDetails(
      label('Manufactured At : 17 Betwa Nagar, 8th Cross', 'Kodihalli, Bangalore,', 'India-560097'),
    );
    expect(maker[0]).toMatchObject({
      value: { name: '', address: '17 Betwa Nagar, 8th Cross Kodihalli, Bangalore, India-560097' },
      isGuess: true,
    });
  });

  it.each(['MRP:-149/-', 'MRP :- 149/-', 'MRP:-₹149/-'])('reads the price in "%s"', (text) => {
    expect(findDetails(label(text)).mrp[0]?.value.paise).toBe(14_900);
  });

  it('does not take the price for returned packs for the price per unit', () => {
    const { unitPrice } = findDetails(
      label('Buy back price: Rs. 12.00 per kg in dry condition', '', '14.90/GM'),
    );
    expect(unitPrice.map(({ value }) => value)).toEqual([{ paise: 1_490, per: 'g' }]);
    const { unitPrice: none } = findDetails(
      label('BUY BACK PRICE FOR EMPTY PACKS IN MH:', '₹6/kg. FOR COLLECTION CENTRES'),
    );
    expect(none).toEqual([]);
  });

  it('suggests a quantity after a colon whose caption was not readable', () => {
    const { netQuantity } = findDetails(label('GHT', [':900 g', 60, 10]));
    expect(netQuantity[0]).toMatchObject({ value: { amountMilli: 900_000 }, isGuess: true });
  });

  it('suggests a quantity before the word "net"', () => {
    const { netQuantity } = findDetails(label('125ml net 3336909'));
    expect(netQuantity[0]).toMatchObject({ value: { amountMilli: 125_000 }, isGuess: true });
  });

  it('does not take a month in a sentence for a stamped date', () => {
    const { madeOn } = findDetails(
      label('the period MAT Oct 2025 in the Battery Category.', '', 'MFD: 07-26'),
    );
    expect(madeOn).toHaveLength(1);
    expect(madeOn[0]).toMatchObject({ value: { month: 7, year: 2026 }, isGuess: false });
  });

  it.each(['#08/26 B0522 @ 07/28', '$08/26₹07/28', '$08/26 ¥07/28'])(
    'prefers a date after a sign, as in "%s", to a piece of a phone number',
    (text) => {
      const { madeOn, mrp } = findDetails(label('1-10-22', '', text));
      expect(madeOn[0]).toMatchObject({ value: { month: 8, year: 2026 }, isGuess: true });
      expect(mrp).toEqual([]);
    },
  );

  it('takes the first of two dates when only the sign of the second was read', () => {
    const { madeOn } = findDetails(label('AX* 220/-. 2.20/g', '08/26 B027 @ 07/28'));
    expect(madeOn[0]).toMatchObject({ value: { month: 8, year: 2026 }, isGuess: true });
  });

  it('still reads a price for several units', () => {
    expect(findDetails(label('MRP:₹40.00/2UNITS')).mrp[0]?.value.paise).toBe(4_000);
    expect(findDetails(label('MRP ₹50/10 g')).mrp).toEqual([]);
  });

  it('reads a price and a price per unit that run together', () => {
    const { mrp, unitPrice } = findDetails(label('AA*313/-1.79/ml'));
    expect(mrp[0]).toMatchObject({ value: { paise: 31_300 }, isGuess: true });
    expect(unitPrice[0]).toMatchObject({ value: { paise: 179, per: 'ml' }, isGuess: true });
  });

  it.each([
    'WHITE ADHESIVE',
    'Liquid Concealer',
    'Black Eyeliner',
    'HYDRO GEL EYE PATCHES',
    'Exercise Book',
    'Wired Mouse',
    'TARANA ANTISEPTIC LIQUID',
  ])('suggests "%s" as the name of the product', (text) => {
    const { commonName } = findDetails(label('Tarana uses fine paper and', '', text));
    expect(commonName[0]).toMatchObject({ value: { text }, isGuess: true });
  });

  it('does not suggest the end of an address as the name of the product', () => {
    const lines = label('Tarana', 'made', 'with', 'care', '(D. & N. H. & D. & D.) India.');
    const larger = lines.map((line, i) => (i === 4 ? { ...line, sizeMm: 9 } : line));
    expect(findDetails(larger).commonName[0]?.value.text ?? '').not.toContain('India');
  });

  it('reads "Nett Wt."', () => {
    const { netQuantity } = findDetails(label('Nett Wt. : 300g.'));
    expect(netQuantity[0]?.value).toMatchObject({ kind: 'mass', amountMilli: 300_000 });
  });

  it('does not take the sign of an open jar or a tiny part for the quantity', () => {
    expect(findDetails(label('Tarana', '12M', '6 M', '0.04g')).netQuantity).toEqual([]);
    const { netQuantity } = findDetails(label('Tarana', '12M', '', '150 mle'));
    expect(netQuantity.map(({ value }) => value.amountMilli)).toEqual([150_000]);
  });

  it.each([
    ['Made in India For EXPORT ONLY', 'India'],
    ['Country of Origin: United Arab Emirates', 'United Arab Emirates'],
    ['Made in P.R.C.', 'P.R.C.'],
  ])('reads the country in "%s"', (text, country) => {
    expect(findDetails(label(text)).countryOfOrigin[0]?.value.text).toBe(country);
  });

  it('prefers the price that the quantity costs to another number after the caption', () => {
    const { mrp } = findDetails(
      label('Net Qty: 250 ml', '', 'MRP: ₹2', '', '<Rs.5.04/ml>', '', '1259.00'),
    );
    expect(mrp[0]).toMatchObject({ value: { paise: 125_900 }, isGuess: true });
    expect(mrp.every(({ isGuess }) => isGuess)).toBe(true);
  });

  it('keeps a price that the quantity does not cost when there is no better one', () => {
    const { mrp } = findDetails(label('Net Qty: 250 ml', 'MRP: ₹200.00', 'USP: ₹1.00/ml'));
    expect(mrp).toHaveLength(1);
    expect(mrp[0]?.value.paise).toBe(20_000);
    expect(mrp[0]?.isGuess).toBeFalsy();
  });

  it.each([
    ['Contact us at the above marketed by address', 'at the above marketed by address'],
    ['write to "Customer Care" at the Brand Owner address', 'at the Brand Owner address'],
    ['Write To: "Manufactured by" Address', 'Manufactured by Address'],
    ['Reach the officer at Regd. Office.', 'at Regd. Office'],
  ])('takes the words of "%s" for the address of consumer care', (text, address) => {
    const lines = label(
      'Marketed by: Tarana Crafts Ltd., 7 Lake Road, Sonitpur - 784 105',
      '',
      text,
      'Customer Care No.: 1800 000 1234',
      'Email: care@tarana.example',
    );
    const [contact] = findDetails(lines).consumerCare;
    expect(contact).toMatchObject({
      value: { address, phone: '1800 000 1234', email: 'care@tarana.example' },
      isGuess: true,
    });
  });

  it('does not make up an address when the pack points to none', () => {
    const lines = label(
      'For mfg. unit address, read the first letter of the batch no.',
      'Customer Care No.: 1800 000 1234',
    );
    expect(findDetails(lines).consumerCare[0]?.value.address).toBe('');
  });
});
