import { afterEach, describe, expect, it, vi } from 'vitest';
import { codesInPhoto } from '../../src/photo/codes';

/** Widths of the bars and gaps of an EAN-13 barcode for 8901234567890. */
const BARS =
  '111' +
  '3112' +
  '1123' +
  '2221' +
  '2212' +
  '1141' +
  '1132' +
  '11111' +
  '1231' +
  '1114' +
  '1312' +
  '1213' +
  '3112' +
  '3211' +
  '111';

async function photo(width: number, height: number, bars = ''): Promise<Blob> {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#111';
  let x = 60;
  [...bars].forEach((bar, i) => {
    if (i % 2 === 0) context.fillRect(x, 50, Number(bar) * 5, 200);
    x += Number(bar) * 5;
  });
  return canvas.convertToBlob();
}

afterEach(() => vi.restoreAllMocks());

describe('codesInPhoto', () => {
  it('reads a barcode, with a scanner that comes from our own site', async () => {
    const opened = vi.spyOn(globalThis, 'fetch');
    const found = await codesInPhoto(await photo(620, 300, BARS));
    expect(found.map(({ text, isQr }) => [text, isQr])).toEqual([['8901234567890', false]]);
    const [[left = 0] = []] = found[0]?.corners ?? [];
    expect(left).toBeGreaterThan(40);
    expect(left).toBeLessThan(80);
    const addresses = opened.mock.calls.map(([address]) => new URL(String(address), location.href));
    expect(addresses.length).toBeGreaterThan(0);
    expect(addresses.map(({ origin }) => origin)).toEqual(addresses.map(() => location.origin));
  });

  it('finds the barcode in a very large photo, and nothing on an empty one', async () => {
    expect(await codesInPhoto(await photo(4000, 600, BARS))).toHaveLength(1);
    expect(await codesInPhoto(await photo(300, 200))).toEqual([]);
  });
});
