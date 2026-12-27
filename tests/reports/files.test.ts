import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { checkLabel } from '../../src/core/rules';
import type { Inspection } from '../../src/inspections/types';
import {
  checkDocument,
  fileNameFor,
  inspectionDocument,
  inspectionsWorkbook,
} from '../../src/reports/check-report';
import { labelDetails } from '../../src/reports/details';
import { columnName, excelFile } from '../../src/reports/excel';
import { jpegSize } from '../../src/reports/word';
import { xml } from '../../src/reports/xml';
import { crc32, zip } from '../../src/reports/zip';
import { goodLabel, PACKED_ON, present } from '../rules/helpers';

/** Reads an archive from its directory, as Word and Excel do. */
function unzip(file: Uint8Array): Record<string, string> {
  const bytes = Buffer.from(file);
  const end = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  let at = bytes.readUInt32LE(end + 16);
  const found: Record<string, string> = {};
  for (let i = 0; i < bytes.readUInt16LE(end + 10); i++) {
    const [method, crc, size, nameLength] = [
      bytes.readUInt16LE(at + 10),
      bytes.readUInt32LE(at + 16),
      bytes.readUInt32LE(at + 20),
      bytes.readUInt16LE(at + 28),
    ];
    const start = bytes.readUInt32LE(at + 42);
    const content = start + 30 + bytes.readUInt16LE(start + 26) + bytes.readUInt16LE(start + 28);
    const raw = bytes.subarray(content, content + size);
    const data = method === 0 ? raw : inflateRawSync(raw);
    expect(crc32(data)).toBe(crc);
    found[bytes.toString('utf8', at + 46, at + 46 + nameLength)] = data.toString('utf8');
    at += 46 + nameLength;
  }
  expect(at).toBe(end);
  return found;
}
const wordsIn = (document = '') =>
  [...document.matchAll(/<w:t[ >][^<]*?>?([^<>]*)<\/w:t>/g)].map(([, text]) => text);

/** The smallest start of a JPEG that is 40 wide and 30 high. */
const JPEG = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xc0, 0, 11, 8, 0, 30, 0, 40, 1, 1, 17, 0, 0xff, 0xd9,
]);

const facts = goodLabel({
  mrp: { state: 'missing' },
  commonName: present({ text: 'Soap <b> & "more" चाय' }),
});
const inspection: Inspection = {
  id: 'a',
  teamId: 't',
  inspectorId: 'i',
  inspectorName: 'Asha',
  createdAt: new Date('2026-12-01T19:00:00Z'),
  product: '=HYPERLINK("x")',
  maker: 'Kaveri',
  shop: '',
  place: 'Pune',
  source: 'photo',
  facts,
  result: checkLabel(facts, PACKED_ON),
  outcome: 'fail',
  failed: ['LG-09'],
  status: 'notice-sent',
  photos: [{ id: 'p', bytes: 20 }],
  history: [
    { at: new Date(0), byId: 'i', by: 'Asha', kind: 'recorded', text: 'Line 1\nLine 2' },
    { at: new Date(0), byId: 'i', by: 'Asha', kind: 'status', status: 'notice-sent', text: '' },
  ],
  search: '',
};

describe('an archive', () => {
  it('can be read again, with names and text in any script', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    const files = [
      { path: 'a/b.xml', data: '<a>चाय</a>' },
      { path: 'नाम.txt', data: new Uint8Array([65, 66]) },
      { path: 'empty', data: '' },
    ];
    expect(unzip(zip(files))).toEqual({ 'a/b.xml': '<a>चाय</a>', 'नाम.txt': 'AB', empty: '' });
  });
});

it('makes any text safe inside XML', () => {
  expect(xml('a<b>&"c"')).toBe('a&lt;b&gt;&amp;&quot;c&quot;');
  expect(xml('ok\u0000\u000b\ufffe😀\ud83d!')).toBe('ok😀\ufffd!');
});

describe('a Word file', () => {
  it('says what was found, what the label needs and what it says', () => {
    const parts = unzip(checkDocument('Soap', checkLabel(facts, PACKED_ON), facts));
    const words = wordsIn(parts['word/document.xml']);
    expect(words).toEqual(
      expect.arrayContaining(['Problems', 'MRP', 'Fail', 'Rule 6(1)(e)', 'Not on the label']),
    );
    expect(words).toContain('Soap &lt;b&gt; &amp; &quot;more&quot; चाय');
    // Nobody needs an importer on this pack, so the report does not mention one.
    expect(words).not.toContain('Importer');
  });

  it('lists other inspections of the same product, and what failed again', () => {
    const item = { ...inspection, barcode: '8901234567890' };
    const earlier = { ...item, id: 'b', shop: 'Shop 9', createdAt: new Date('2026-11-01') };
    const read = (others: Inspection[]) =>
      wordsIn(unzip(inspectionDocument(item, 'Pune', [], others))['word/document.xml']);
    expect(read([earlier])).toEqual(
      expect.arrayContaining([
        '8901234567890',
        'Other inspections of this product',
        'Failed on an earlier pack too: MRP.',
        'Shop 9, Pune',
      ]),
    );
    const passed = { ...earlier, outcome: 'pass' as const, failed: [] };
    expect(read([passed]).join()).not.toContain('earlier pack');
    expect(read([])).not.toContain('Other inspections of this product');
  });

  it('holds the photos, history and place of an inspection', () => {
    const parts = unzip(inspectionDocument(inspection, 'Pune office', [JPEG, JPEG]));
    const document = parts['word/document.xml'] ?? '';
    expect(Object.keys(parts)).toEqual(
      expect.arrayContaining(['word/media/photo1.jpeg', 'word/media/photo2.jpeg']),
    );
    expect(document.match(/r:embed="photo\d"/g)).toEqual(['r:embed="photo1"', 'r:embed="photo2"']);
    expect(wordsIn(document)).toEqual(
      expect.arrayContaining(['Pune', 'Notice sent', 'Line 2', 'Status changed to “Notice sent”']),
    );
    expect(document).toContain('cx="5280000" cy="3960000"');
  });

  it('gives the reason when a product is not covered', () => {
    const other = goodLabel({}, { category: 'unsupported' });
    const parts = unzip(checkDocument('Pills', checkLabel(other, PACKED_ON), other));
    expect(parts['word/document.xml']).toContain('does not cover');
  });

  it('reads the size of a photo, and copes with a damaged one', () => {
    expect(jpegSize(JPEG)).toEqual({ width: 40, height: 30 });
    expect(jpegSize(JPEG.slice(0, 9))).toBeUndefined();
    expect(
      jpegSize(new Uint8Array([0xff, 0xd8, 0xff, 0xd9, 0, 2, 0, 0, 0, 0, 0, 0])),
    ).toBeUndefined();
    const broken = JPEG.slice(0, 12);
    expect(unzip(inspectionDocument(inspection, 'T', [broken]))).toBeTruthy();
  });
});

describe('an Excel file', () => {
  it('has real dates and numbers, and never runs text as a formula', () => {
    const parts = unzip(inspectionsWorkbook([inspection]));
    const [list, problems] = [1, 2].map((n) => parts[`xl/worksheets/sheet${n}.xml`] ?? '');
    // 19:00 in London is already 2 December in India.
    expect(list).toContain('<c r="A2" s="2"><v>46358</v></c>');
    expect(list).toContain('<c r="I2"><v>1</v></c>');
    expect(list).toContain('t="inlineStr"><is><t xml:space="preserve">=HYPERLINK(&quot;x&quot;)');
    expect(list).not.toContain('<f>');
    expect(list).toContain('<autoFilter ref="A1:L2"/>');
    expect(problems).toContain('MRP');
  });

  it('writes every kind of place and result in words', () => {
    const row = { ...inspection, shop: 'bazaar.example', failed: [] };
    const others = [
      { ...row, source: 'listing', outcome: 'pass', status: 'no-action' },
      { ...row, source: 'artwork', outcome: 'not-checked', status: 'resolved' },
    ] as const;
    const parts = unzip(inspectionsWorkbook(others));
    const list = parts['xl/worksheets/sheet1.xml'];
    for (const text of ['Online listing', 'Artwork', 'bazaar.example', 'No action needed']) {
      expect(list).toContain(`>${text}<`);
    }
    // With nothing below the titles, there is still a valid sheet.
    expect(parts['xl/worksheets/sheet2.xml']).toContain('Failed check');

    const listing = { ...inspection, ...others[0], failed: [], history: [] };
    const words = wordsIn(unzip(inspectionDocument(listing, 'T', []))['word/document.xml']);
    expect(words).toContain('Website or app');
    expect(words).not.toContain('Photos');
  });

  it('names columns after Z, and shortens text that Excel would refuse', () => {
    expect([0, 25, 26, 51, 52, 701, 702].map(columnName)).toEqual([
      'A',
      'Z',
      'AA',
      'AZ',
      'BA',
      'ZZ',
      'AAA',
    ]);
    const long = { name: 'S', columns: [{ title: 'T', width: 9 }], rows: [['x'.repeat(40_000)]] };
    const sheet = unzip(excelFile([long]))['xl/worksheets/sheet1.xml'];
    expect(sheet?.match(/x{100,}/)?.[0]).toHaveLength(32_767);
  });
});

it('reads checks that were saved before a detail existed', () => {
  const older = goodLabel();
  const saved = structuredClone(older) as { fields: Partial<typeof older.fields> };
  delete saved.fields.dimensions;
  delete saved.fields.bestBefore;
  const labels = labelDetails(saved as typeof older, checkLabel(older, PACKED_ON)).map(
    ({ label }) => label,
  );
  expect(labels).toContain('MRP');
  expect(labels).not.toContain('Dimensions');
});

it('puts every kind of detail into words', () => {
  const every = goodLabel({
    importer: present({ name: 'Sona', address: '' }),
    countryOfOrigin: present({ text: 'Japan' }),
    unitPrice: present({ paise: 25, per: 'other' }),
    originDot: present({ colour: 'other', atTopOfPanel: null }),
    dimensions: present({ text: '90 cm x 150 cm' }),
    bestBefore: present({ text: 'Best before 12/11/2027' }),
    packer: { state: 'unknown' },
  });
  const details = labelDetails(every, checkLabel(every, PACKED_ON));
  expect(Object.fromEntries(details.map(({ label, value }) => [label, value]))).toMatchObject({
    Importer: 'Sona',
    'Country of origin': 'Japan',
    Dimensions: '90 cm x 150 cm',
    'Best before date': 'Best before 12/11/2027',
    'Unit sale price': 'Rs 0.25 per something else',
    'Green, red or brown dot': 'Another colour',
    MRP: 'Rs 125.00, inclusive of all taxes',
    'Month and year of manufacture': 'November 2026',
  });
});

it('names what a label lacks only when this product needs it', () => {
  const label = goodLabel({
    mrp: present({ paise: 12_500, saysInclusiveOfAllTaxes: false }),
    unitPrice: present({ paise: 25, per: 'g' }),
    packer: present({ name: 'Mira Packers', address: 'Pune 411001' }),
    originDot: present({ colour: 'green', atTopOfPanel: true }),
    commonName: present({ text: '' }),
    consumerCare: { state: 'missing' },
    importer: { state: 'missing' },
  });
  const read = (result: Parameters<typeof labelDetails>[1]) =>
    Object.fromEntries(labelDetails(label, result).map(({ label: name, value }) => [name, value]));
  const details = read(checkLabel(label, PACKED_ON));
  expect(details).toMatchObject({
    MRP: 'Rs 125.00',
    'Unit sale price': 'Rs 0.25 per g',
    Packer: 'Mira Packers, Pune 411001',
    'Green, red or brown dot': 'A green dot',
    'Product name': 'Empty',
    'Consumer care': 'Not on the label',
  });
  expect(details).not.toHaveProperty('Importer');
  // A product that is not covered needs nothing.
  const other = { ...label, product: { ...label.product, category: 'unsupported' as const } };
  expect(read(checkLabel(other, PACKED_ON))).not.toHaveProperty('Consumer care');
});

it('makes file names that every system accepts', () => {
  expect(fileNameFor('Hair Oil, 200 ml!', 'docx')).toBe('hair-oil-200-ml.docx');
  expect(fileNameFor('चाय', 'docx')).toBe('label-check.docx');
});
