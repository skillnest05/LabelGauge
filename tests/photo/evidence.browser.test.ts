import { expect, it } from 'vitest';
import type { ArtworkPage } from '../../src/pdf/artwork';
import { evidencePhoto, MOST_BYTES } from '../../src/photo/evidence';

type Paint = (context: CanvasRenderingContext2D) => void;
function drawing(width: number, height: number, paint?: Paint): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width, height];
  paint?.(canvas.getContext('2d') as CanvasRenderingContext2D);
  return canvas;
}
const blobOf = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob>((resolve) => canvas.toBlob((blob) => resolve(blob as Blob), type));
const sizeOf = async (photo: Blob) => {
  const { width, height } = await createImageBitmap(photo);
  return [width, height];
};

/** Puts a note into a JPEG in the place where phones write where a photo was taken. */
async function withNote(photo: Blob, note: string): Promise<Blob> {
  const bytes = new Uint8Array(await photo.arrayBuffer());
  const text = new TextEncoder().encode(`Exif\0\0${note}`);
  const head = new Uint8Array([0xff, 0xe1, 0, text.length + 2]);
  return new Blob([bytes.slice(0, 2), head, text, bytes.slice(2)], { type: 'image/jpeg' });
}

it('leaves out what a phone hides in its photos', async () => {
  const plain = await blobOf(
    drawing(300, 200, (context) => context.fillRect(0, 0, 150, 200)),
    'image/jpeg',
  );
  const photo = await withNote(plain, 'GPS 12.9716 N 77.5946 E');
  expect(await photo.text()).toContain('GPS 12.9716');
  const kept = await evidencePhoto(photo);
  expect(kept.type).toBe('image/jpeg');
  expect(await kept.text()).not.toMatch(/GPS|Exif/);
  expect(await sizeOf(kept)).toEqual([300, 200]);
});

it('makes a large, noisy photo small enough', async () => {
  const noise = drawing(3000, 2000, (context) => {
    const image = context.createImageData(3000, 2000);
    const colours = new Uint32Array(image.data.buffer);
    for (let i = 0; i < colours.length; i++) colours[i] = 0xff000000 | (Math.random() * 0xffffff);
    context.putImageData(image, 0, 0);
  });
  const kept = await evidencePhoto(await blobOf(noise, 'image/jpeg'));
  expect(await sizeOf(kept)).toEqual([1600, 1067]);
  expect(kept.size).toBeLessThanOrEqual(MOST_BYTES);
});

it('keeps a checked page, and puts see-through parts on white', async () => {
  const draw: ArtworkPage['draw'] = async ([, , width, height], scale) =>
    drawing(Math.round((width ?? 0) * scale), Math.round((height ?? 0) * scale));
  const page = { widthMm: 80, heightMm: 40, draw } as unknown as ArtworkPage;
  const kept = await createImageBitmap(await evidencePhoto(page));
  expect([kept.width, kept.height]).toEqual([1600, 800]);
  const context = drawing(4, 4).getContext('2d') as CanvasRenderingContext2D;
  context.drawImage(kept, 0, 0);
  expect([...context.getImageData(1, 1, 1, 1).data]).toEqual([255, 255, 255, 255]);
});
