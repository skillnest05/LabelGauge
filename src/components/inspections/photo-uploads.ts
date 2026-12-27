import type { ArtworkPage } from '../../pdf/artwork';
import { send } from '../account/request';

/** As many photos as one inspection can have. The server checks this too. */
export const MOST_PHOTOS = 6;

/**
 * Adds photos to an inspection, one after another, so that a weak connection only has to carry one
 * at a time. Gives back those that did not arrive, to try again.
 */
export async function uploadPhotos<T extends Blob | ArtworkPage>(
  inspectionId: string,
  photos: readonly T[],
  onProgress: (number: number) => void,
): Promise<{ failed: T[]; message?: string | undefined }> {
  const { evidencePhoto } = await import('../../photo/evidence');
  const failed: T[] = [];
  let message: string | undefined;
  for (const [i, photo] of photos.entries()) {
    onProgress(i + 1);
    let small: Blob;
    try {
      small = await evidencePhoto(photo);
    } catch {
      failed.push(photo);
      message = 'One of these is not a photo we can open. Use JPEG or PNG.';
      continue;
    }
    const answer = await send('POST', `/api/inspections/${inspectionId}/photos`, small);
    if (answer.status !== 201) {
      failed.push(photo);
      message = answer.message;
    }
  }
  return { failed, message };
}
