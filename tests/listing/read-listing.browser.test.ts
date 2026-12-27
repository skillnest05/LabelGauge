import { describe, expect, it } from 'vitest';
import { answersFrom } from '../../src/checker/draft';
import { listingLines } from '../../src/listing/lines';
import { readListing } from '../../src/listing/read-listing';
import packUrl from '../photo/pack.jpg?url';

const TABLE = `Dishwash Powder, Lemon
M.R.P.: ₹125.00 (Inclusive of all taxes)
Product details
Manufacturer \u200f : \u200e Kaveri Home Care Pvt Ltd, 14 Residency Road, Bengaluru, Karnataka 560025
Net Quantity\t500 g
Country of Origin\tIndia`;

const STACKED = `• Generic Name: Hair oil
Net Quantity
200 ml
MRP
₹ 240 (incl. of all taxes)
Unit price: ₹1.20/ml
Imported by: Sona Traders, 17 Naini Road, Prayagraj, Uttar Pradesh 211008
Country of Origin: Thailand`;

describe('listingLines', () => {
  it('cleans up what shopping sites put around the text', () => {
    expect(listingLines(TABLE)).toEqual([
      'Dishwash Powder, Lemon',
      'M.R.P.: ₹125.00 (Inclusive of all taxes)',
      'Product details',
      'Manufacturer: Kaveri Home Care Pvt Ltd, 14 Residency Road, Bengaluru, Karnataka 560025',
      'Net Quantity: 500 g',
      'Country of Origin: India',
    ]);
    expect(listingLines('  *  one\r\n\r\ntwo\t')).toEqual(['one', '', 'two']);
  });
});

describe('readListing', () => {
  it('finds the details in pasted text', async () => {
    const { source, reading, pages, close } = await readListing(TABLE, []);
    const { maker, netQuantity, mrp, countryOfOrigin } = answersFrom(reading.suggestions);
    expect(source).toBe('listing');
    expect(maker.values).toMatchObject({ name: 'Kaveri Home Care Pvt Ltd' });
    expect(netQuantity.values).toMatchObject({ amount: '500', unit: 'g' });
    expect(mrp.values).toEqual({ rupees: '125.00', inclusive: 'yes' });
    expect(countryOfOrigin.values).toEqual({ text: 'India' });

    const [page] = pages;
    expect(page?.isText).toBe(true);
    const line = page?.lines[0];
    expect(mrp.mark?.evidence.box).toEqual(page?.lines[1]?.box);
    expect(mrp.mark?.letters).toEqual({ state: 'unmeasurable' });
    expect(line && (await page.measureContrast(line))).toBeUndefined();
    expect(await page?.hasGraphics([0, 0, 1, 1])).toBe(false);
    expect(await page?.measureShapes([0, 0, 1, 1], '')).toMatchObject({ letters: {} });
    expect(await page?.draw([0, 0, 1, 1], 1)).toBeInstanceOf(HTMLCanvasElement);
    close();
  });

  it('copes with a page that has no text at all', async () => {
    const { reading, pages } = await readListing(' \n\t ', []);
    expect(pages).toEqual([]);
    expect(reading.lines).toEqual([]);
    const { pages: marks } = await readListing('\u200e\n', []);
    expect(marks[0]).toMatchObject({ lines: [], widthMm: 1, heightMm: 1 });
    expect(marks[0]?.measure([])).toMatchObject({ box: undefined });
  });

  it('finds values on the line under their label', async () => {
    const { reading } = await readListing(STACKED, []);
    const { importer, netQuantity, mrp, unitPrice } = answersFrom(reading.suggestions);
    expect(netQuantity.values).toMatchObject({ amount: '200', unit: 'ml' });
    expect(mrp.values).toEqual({ rupees: '240.00', inclusive: 'yes' });
    expect(unitPrice.values).toEqual({ rupees: '1.20', per: 'ml' });
    expect(importer.values).toMatchObject({ name: 'Sona Traders' });
  });

  it('reads a screenshot and pasted text together', { timeout: 60_000 }, async () => {
    const screenshot = await (await fetch(packUrl)).blob();
    const { source, pages, reading, close, ...rest } = await readListing(
      'Country of Origin: Nepal',
      [screenshot],
    );
    const { mrp, countryOfOrigin } = answersFrom(reading.suggestions);
    expect([source, pages.length, 'measureWith' in rest]).toEqual(['listing', 2, false]);
    expect(mrp).toMatchObject({ values: { rupees: '156.00' }, mark: { evidence: { page: 1 } } });
    expect(countryOfOrigin).toMatchObject({
      values: { text: 'Nepal' },
      mark: { evidence: { page: 2 } },
    });
    close();
  });
});

describe('the text of a whole product page', () => {
  const PAGE = `Lemon dish soap by Kaveri
MRP: ₹125.00 (Inclusive of all taxes)
Net Quantity: 500 g
You may also like
Net Quantity: 1 kg`;

  it('offers the first line as the name, and asks about details that it gives twice', async () => {
    const { reading } = await readListing(PAGE, [], { isWholePage: true });
    const { commonName, netQuantity, mrp } = reading.suggestions;
    expect(commonName[0]).toMatchObject({
      value: { text: 'Lemon dish soap by Kaveri' },
      isGuess: true,
    });
    expect(netQuantity).toHaveLength(2);
    expect(netQuantity.every(({ isGuess }) => isGuess)).toBe(true);
    expect(mrp[0]?.isGuess).toBeFalsy();
  });

  it('copes with an empty page', async () => {
    const { reading } = await readListing(' ', [], { isWholePage: true });
    expect(reading.suggestions.commonName).toEqual([]);
  });
});
