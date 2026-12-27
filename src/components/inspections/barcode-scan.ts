import { readBarcode } from '../../inspections/barcode';
import type { ArtworkPage } from '../../pdf/artwork';

interface Detector {
  detect(image: Blob): Promise<{ rawValue: string }[]>;
}
type DetectorClass = new (options: { formats: string[] }) => Detector;

/**
 * Looks for a barcode in photos with the scanner that Chrome has on Android phones. Other browsers
 * have none, and then the user types the number.
 */
export async function scanBarcode(
  photos: readonly (Blob | ArtworkPage)[],
): Promise<string | undefined> {
  const { BarcodeDetector } = globalThis as { BarcodeDetector?: DetectorClass };
  if (!BarcodeDetector || photos.length === 0) return undefined;
  try {
    const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a'] });
    const { evidencePhoto } = await import('../../photo/evidence');
    for (const photo of photos) {
      const found = await detector.detect(
        photo instanceof Blob ? photo : await evidencePhoto(photo),
      );
      const barcode = found.map(({ rawValue }) => readBarcode(rawValue)).find(Boolean);
      if (barcode) return barcode;
    }
  } catch {
    // A phone may have the scanner but not its data. Typing always works.
  }
  return undefined;
}
