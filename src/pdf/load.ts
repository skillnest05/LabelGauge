import type { PhotoScale } from '../core/photo/scale';
import type { Source } from '../core/rules/types';
import { openArtwork, type ArtworkPage } from './artwork';
import { openPages, readPages, type LabelReading } from './read-label';

export interface LoadedLabel {
  source: Source;
  /** Frees the memory that the artwork or the photos use. */
  close: () => void;
  pages: ArtworkPage[];
  reading: LabelReading;
  /** Listings only: the product page that was opened. */
  link?: string;
  /** Photos only: the number of a barcode in them. */
  barcode?: string;
  /** Photos only: the real size on each photo that shows the printed card. */
  cards?: readonly (PhotoScale | undefined)[];
  /** Photos only: measures again, with a real size marked on some of them. */
  measureWith?: (scales: readonly (PhotoScale | undefined)[]) => LoadedLabel;
}

/** Opens a PDF and reads its label. The file stays in this browser. */
export async function loadLabel(data: Uint8Array): Promise<LoadedLabel> {
  const artwork = await openArtwork(data, { assetsUrl: '/pdfjs/' });
  try {
    const pages = await openPages(artwork);
    const reading = await readPages(pages);
    return { source: 'artwork', close: () => void artwork.close(), pages, reading };
  } catch (error) {
    await artwork.close();
    throw error;
  }
}

export { ArtworkError, MAX_BYTES, MAX_PAGES } from './artwork';
export { measureDetail, measureMarkedShapes } from './read-label';
