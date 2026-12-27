import { readBarcode } from '../../inspections/barcode';

/** Looks for the barcode of a product in photos. Without one, the user types the number. */
export async function scanBarcode(photos: readonly Blob[]): Promise<string | undefined> {
  try {
    const { codesInPhoto } = await import('../../photo/codes');
    for (const photo of photos) {
      const codes = await codesInPhoto(photo);
      const barcode = codes
        .map(({ isQr, text }) => (isQr ? undefined : readBarcode(text)))
        .find(Boolean);
      if (barcode) return barcode;
    }
  } catch {
    // The scanner did not load, or a file is not a photo. Typing always works.
  }
  return undefined;
}
