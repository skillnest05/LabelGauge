import { openArtwork, type Artwork, type ArtworkPage } from './artwork';
import { openPages, readPages, type LabelReading } from './read-label';

export interface LoadedLabel {
  artwork: Artwork;
  pages: ArtworkPage[];
  reading: LabelReading;
}

/** Opens a PDF and reads its label. The file stays in this browser. */
export async function loadLabel(data: Uint8Array): Promise<LoadedLabel> {
  const artwork = await openArtwork(data, { assetsUrl: '/pdfjs/' });
  try {
    const pages = await openPages(artwork);
    return { artwork, pages, reading: await readPages(pages) };
  } catch (error) {
    await artwork.close();
    throw error;
  }
}

export { ArtworkError, MAX_BYTES, MAX_PAGES } from './artwork';
export { measureDetail, measureMarkedShapes } from './read-label';
