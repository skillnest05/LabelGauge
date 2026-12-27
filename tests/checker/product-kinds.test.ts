import { describe, expect, it } from 'vitest';
import { kindFrom, PRODUCT_KINDS } from '../../src/checker/product-kinds';

describe('kindFrom', () => {
  it.each([
    ['Dishwash Powder', '', 'cleaner'],
    ['Fabric Conditioner', '', 'cleaner'],
    ['Hair Conditioner', '', 'cosmetic'],
    ['Bathing Soap', '', 'soap'],
    ['Agarbatti', '', 'incense'],
    ['Bath Towel', '', 'sized'],
    ['USB Cable', '', 'electronic'],
    ['Soan Cream Biscuits', 'FSSAI Lic. No. 10012345678901', 'food'],
    ['Pan Masala', 'fssai', 'pan-masala'],
  ])('takes %s to be what it says', (name, text, kind) => {
    expect(kindFrom(name, `${name}\n${text}`)).toBe(kind);
  });

  it('says nothing about words that it does not know, or that stand elsewhere', () => {
    expect(kindFrom('Wall Clock', 'Wipe with soap and water')).toBeUndefined();
    expect(kindFrom('', '')).toBeUndefined();
  });
});

it('leaves open what differs between products of one kind', () => {
  expect(PRODUCT_KINDS.other.answers).toMatchObject({ sizeMatters: null, goesOff: null });
  expect(PRODUCT_KINDS.sized.answers.sizeMatters).toBe(true);
});
