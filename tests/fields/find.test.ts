import { describe, expect, it } from 'vitest';
import { findDetails, otherText, type LabelLine } from '../../src/core/fields';
import { findCaptions, findSplitCaption } from '../../src/core/fields/captions';
import { originalRange, toPlain } from '../../src/core/fields/text';

/** Lines of 3 mm text, 5 mm apart. A tab starts a second column 60 mm to the right. */
function label(...texts: string[]): LabelLine[] {
  return texts.flatMap((text, row) =>
    text.split('\t').flatMap((cell, column) =>
      cell === ''
        ? []
        : [
            {
              text: cell,
              page: 1,
              start: [10 + column * 60, 10 + row * 5] as [number, number],
              angle: 0,
              lengthMm: cell.length * 1.5,
              sizeMm: 3,
            },
          ],
    ),
  );
}
const partsText = (lines: LabelLine[], parts: { line: number; start: number; end: number }[]) =>
  parts.map(({ line, start, end }) => lines[line]?.text.slice(start, end));

describe('toPlain', () => {
  it('remembers where each letter came from', () => {
    const plain = toPlain('कुल  ५०० g');
    const at = plain.text.indexOf('500');
    const [start, end] = originalRange(plain, at, at + 3);
    expect(plain.original.slice(start, end)).toBe('५००');
    expect(originalRange(plain, 2, 2)).toEqual([0, 0]);
  });
});

describe('findCaptions', () => {
  const kinds = (text: string) => findCaptions(toPlain(text).text).map(({ kind }) => kind);

  it.each([
    ['Mfd. & Mktd. by: X', ['maker']],
    ['Mfg. Date: 04/26', ['madeOn']],
    ['Mfg. Lic. No. 12', ['other']],
    ['MRP ₹50 USP ₹0.50/ml', ['mrp', 'unitPrice']],
    ['Old MRP ₹60 New MRP ₹50', ['other', 'mrp']],
    ['Net Qty / शुद्ध मात्रा: 5 g', ['netQuantity']],
    ['Best before 9 months from the date of packing', ['other']],
    ['Date of Packing: 04/26', ['packedOn']],
    ["Write to us at the manufacturer's address", []],
    ['अ धकतम खुदरा मूल्य', ['mrp']],
    ['A premium blend', []],
  ])('reads "%s"', (text, expected) => expect(kinds(text)).toEqual(expected));
});

describe('findSplitCaption', () => {
  it('finds a caption that runs over the line end', () => {
    expect(findSplitCaption('Sold here. Customer', 'care: 1800')).toMatchObject({
      kind: 'consumerCare',
      start: 11,
    });
  });

  it('does not swallow a sentence or the next caption', () => {
    expect(findSplitCaption('Best before 9 months from', 'packing MRP 50')).toBeUndefined();
    expect(
      findSplitCaption('Best before 9 months from', 'the day you open this lovely pack'),
    ).toBeUndefined();
  });
});

describe('findDetails', () => {
  it('reads beside, across a row and below', () => {
    const beside = findDetails(label('Net Qty: 500 g'));
    const across = findDetails(label('Net Qty\t500 g'));
    const under = findDetails(label('Net Qty', '500 g'));
    for (const found of [beside, across, under]) {
      expect(found.netQuantity[0]).toMatchObject({
        value: { amountMilli: 500_000 },
        isGuess: false,
      });
    }
  });

  it('says which printed text each detail came from', () => {
    const lines = label('Batch A1  MRP: Rs. 50.00 only', 'Net Wt', '1 kg');
    const { mrp, netQuantity } = findDetails(lines);
    expect(partsText(lines, mrp[0]?.parts ?? [])).toEqual(['MRP: Rs. 50.00']);
    expect(partsText(lines, netQuantity[0]?.parts ?? [])).toEqual(['Net Wt', '1 kg']);
  });

  it('keeps positions right after an emoji', () => {
    const lines = label('🌿🌿 MRP ₹50 🌿 extra');
    const { mrp } = findDetails(lines);
    expect(partsText(lines, mrp[0]?.parts ?? [])).toEqual(['MRP ₹50']);
    expect(otherText(lines, mrp[0]?.parts ?? []).replace(/\s+/g, ' ')).toBe('🌿🌿 🌿 extra');
  });

  it('does not take a value that belongs to the next caption', () => {
    const { mrp, madeOn } = findDetails(label('MRP:', 'Pkd: 04/2026', 'Batch: 77'));
    expect(mrp).toEqual([]);
    expect(madeOn[0]?.value).toEqual({ month: 4, year: 2026 });
  });

  it('does not reach past another caption in the same row', () => {
    const { netQuantity } = findDetails(label('Net Qty\tMRP\t50 g'));
    expect(netQuantity.filter(({ isGuess }) => !isGuess)).toEqual([]);
  });

  it('puts the date of making before the date of packing', () => {
    const { madeOn } = findDetails(label('Pkd: 05/2026', 'Mfg Date: 04/2026'));
    expect(madeOn.map(({ value }) => value.month)).toEqual([4, 5]);
  });

  it('reads a company name and an address over several lines', () => {
    const { maker } = findDetails(
      label(
        'Manufactured by:',
        'Acme Foods Pvt. Ltd.,',
        '18 Mill Road, Pune,',
        'Maharashtra 411001',
        'Recipe ideas inside',
      ),
    );
    expect(maker[0]?.value).toEqual({
      name: 'Acme Foods Pvt. Ltd.',
      address: '18 Mill Road, Pune, Maharashtra 411001',
    });
  });

  it.each([
    [['Mfd by: Annapoorna', 'Foods Pvt. Ltd., Plot 18, Pune 411001'], 'Annapoorna Foods Pvt. Ltd.'],
    [['Mfd by: Ningbo Goods Co., Ltd., 88 Port Road, Ningbo'], 'Ningbo Goods Co., Ltd.'],
    [['Mfd by: Acme Foods | 88 Port Road, Pune 411001'], 'Acme Foods'],
  ])('reads the whole company name in %j', (lines, name) => {
    expect(findDetails(label(...lines)).maker[0]?.value.name).toBe(name);
  });

  it('uses the address the consumer care line points to', () => {
    const { consumerCare } = findDetails(
      label(
        'Mfd by: Acme, 1 Mill Road, Pune 411001',
        'Customer Care: 1800 000 1234, at the above address',
      ),
    );
    expect(consumerCare[0]?.value).toEqual({
      name: 'Customer Care',
      address: '1 Mill Road, Pune 411001',
      phone: '1800 000 1234',
      email: '',
    });
  });

  it('uses the importer’s address when the care line points to it', () => {
    const { consumerCare } = findDetails(
      label(
        'Mfd by: Acme, Ningbo, China',
        '',
        'Imported by: Trail, 3 Marol, Mumbai 400059',
        '',
        'For complaints: care@trail.example, at the importer’s address',
      ),
    );
    expect(consumerCare[0]?.value).toEqual({
      name: '',
      address: '3 Marol, Mumbai 400059',
      phone: '',
      email: 'care@trail.example',
    });
  });

  it('knows when the tax wording is missing or on the next line', () => {
    const inclusive = (...lines: string[]) =>
      findDetails(label(...lines)).mrp[0]?.value.saysInclusiveOfAllTaxes;
    expect(inclusive('MRP ₹50')).toBe(false);
    expect(inclusive('MRP ₹50 (Inclusive of', 'all taxes)')).toBe(true);
  });

  it('marks details without a caption as guesses', () => {
    const { netQuantity, unitPrice } = findDetails(label('250 ml', '₹0.40/ml'));
    expect(netQuantity[0]).toMatchObject({ isGuess: true, value: { text: '250 ml' } });
    expect(unitPrice[0]).toMatchObject({ isGuess: true, value: { paise: 40, per: 'ml' } });
  });

  it('reads turned text and keeps pages apart', () => {
    const [caption, value] = label('Net Qty', '500 g') as [LabelLine, LabelLine];
    const turned = [
      { ...caption, angle: 90, start: [50, 10] as [number, number] },
      { ...value, angle: 90, start: [45, 10] as [number, number] },
    ];
    expect(findDetails(turned).netQuantity[0]?.isGuess).toBe(false);
    expect(findDetails([caption, { ...value, page: 2 }]).netQuantity[0]?.isGuess).toBe(true);
  });

  it('reads captions that are split over two lines', () => {
    const lines = label(
      'Building blocks for children. Month and year of',
      'manufacture: May 2026. Made of safe wood. Customer',
      'care: Mr. A. Nair, 77 Sadar Bazaar, Delhi 110006. Telephone: 011-',
      '0000-7700.',
    );
    const { madeOn, consumerCare } = findDetails(lines);
    expect(madeOn[0]?.value).toEqual({ month: 5, year: 2026 });
    expect(partsText(lines, madeOn[0]?.parts ?? [])).toEqual([
      'Month and year of',
      'manufacture: May 2026',
    ]);
    expect(consumerCare[0]?.value).toEqual({
      name: 'Mr. A. Nair',
      address: '77 Sadar Bazaar, Delhi 110006',
      phone: '011-0000-7700',
      email: '',
    });
  });

  it('reads past a second contact word that is split over two lines', () => {
    const { consumerCare } = findDetails(
      label(
        'For complaints write to: Manager - Consumer',
        'Services, Park Street, Kolkata 700016. Ph: 1800 000 3400',
      ),
    );
    expect(consumerCare[0]?.value).toMatchObject({
      name: 'Manager - Consumer Services',
      address: 'Park Street, Kolkata 700016',
    });
  });

  it('ends a company address where a split caption begins', () => {
    const { maker } = findDetails(
      label('Made by: Acme, 19 Temple Street, Madurai. Consumer', 'Care Officer: 0452-000-9191'),
    );
    expect(maker[0]?.value.address).toBe('19 Temple Street, Madurai');
  });

  it('does not join two whole captions that sit one above the other', () => {
    const { netQuantity } = findDetails(label('शुद्ध मात्रा', 'Net Quantity: 120 ml'));
    expect(netQuantity[0]?.value.text).toBe('Net Quantity: 120 ml');
  });

  it('uses the English name of an office whose caption is in two languages', () => {
    const { consumerCare } = findDetails(
      label('ग्राहक सेवा / Customer Care: Lalbagh, Kannauj 209725. Phone: 05694 000 120'),
    );
    expect(consumerCare[0]?.value).toMatchObject({
      name: 'Customer Care',
      address: 'Lalbagh, Kannauj 209725',
    });
  });

  it('leaves the second language of a caption out of the address', () => {
    const { consumerCare } = findDetails(
      label('Customer Care / ग्राहक सेवा: Lalbagh, Kannauj 209725. Phone: 05694 000 120'),
    );
    expect(consumerCare[0]?.value.address).toBe('Lalbagh, Kannauj 209725');
  });

  it('reads a phone line that is set a little lower, and only suggests a far one', () => {
    const [care, phone] = label(
      'Consumer care manager, 3 Mill Road, Thane 421501',
      'Ph: 0251 000 8055',
    );
    const at = (y: number) =>
      findDetails([care as LabelLine, { ...(phone as LabelLine), start: [10, y] }]).consumerCare[0];
    const value = expect.objectContaining({ phone: '0251 000 8055' });
    expect(at(17)).toMatchObject({ value, isGuess: false });
    expect(at(30)).toMatchObject({ value, isGuess: true });
  });

  it('finds nothing on an empty label', () => {
    expect(Object.values(findDetails([])).flat()).toEqual([]);
  });
});

describe('text around the details', () => {
  it('keeps "when packed" with the quantity instead of reading it as a packing date', () => {
    for (const words of ['when packed', 'at the time of packing']) {
      const { netQuantity, madeOn } = findDetails(label(`Net Wt: 200 g ${words}`));
      expect(netQuantity[0]?.value.text).toBe(`Net Wt: 200 g ${words}`);
      expect(madeOn).toEqual([]);
    }
  });

  it.each(['For complaints contact: ', 'Complaints: '])(
    'takes the company named after "%s" as the contact',
    (caption) => {
      const { consumerCare } = findDetails(
        label(
          `${caption}Tarana Crafts, 9 Fort Road, Jaipur 302002, Tel 0141 000 5566, help@tarana.example.com`,
        ),
      );
      expect(consumerCare[0]?.value).toEqual({
        name: 'Tarana Crafts',
        address: '9 Fort Road, Jaipur 302002',
        phone: '0141 000 5566',
        email: 'help@tarana.example.com',
      });
    },
  );

  it('does not take an address, a phone number or "the above address" as a name', () => {
    for (const rest of [
      '9 Fort Road, Jaipur 302002, Tel 0141 000 5566',
      '1800 000 1122, help@tarana.example.com',
      'at the above address, Tel 0141 000 5566',
      'Tel 0141 000 5566, help@tarana.example.com',
    ]) {
      const { consumerCare } = findDetails(label(`For complaints: ${rest}`));
      expect(consumerCare[0]?.value.name).toBe('');
    }
  });
});
