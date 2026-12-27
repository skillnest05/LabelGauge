import type { ArtworkPage } from '../pdf/artwork';

const LONGEST_SIDE = 1600;
/** The server refuses photos above 700 KB. */
export const MOST_BYTES = 650_000;

/**
 * Makes a photo small enough to keep with an inspection. Drawing it again also leaves out what a
 * phone writes into its photos, such as the place where it was taken.
 */
export async function evidencePhoto(from: Blob | ArtworkPage): Promise<Blob> {
  const picture = from instanceof Blob ? await createImageBitmap(from) : await drawn(from);
  const share = Math.min(1, LONGEST_SIDE / Math.max(picture.width, picture.height));
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(picture.width * share)),
    Math.max(1, Math.round(picture.height * share)),
  );
  const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
  context.imageSmoothingQuality = 'high';
  // A see-through picture would turn black as a JPEG.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  if (picture instanceof ImageBitmap) picture.close();

  let photo = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.82 });
  for (const quality of [0.65, 0.45, 0.25]) {
    if (photo.size <= MOST_BYTES) break;
    photo = await canvas.convertToBlob({ type: 'image/jpeg', quality });
  }
  canvas.width = canvas.height = 0;
  return photo;
}

function drawn(page: ArtworkPage): Promise<HTMLCanvasElement> {
  const { widthMm, heightMm } = page;
  return page.draw([0, 0, widthMm, heightMm], LONGEST_SIDE / Math.max(widthMm, heightMm));
}
