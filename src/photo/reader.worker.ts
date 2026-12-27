import { findCodes, type PhotoCode } from './codes';
import { drawPhoto, loadReader, type PhotoText, type TextReader } from './reader';

/** The page sends where the files are, and then photos one by one. */
export type Request = { assetsUrl: string } | { photo: ImageBitmap };
export type Reply =
  | { isReady: true }
  /** Places are on the photo as `drawPhoto` draws it in the position of the text. */
  | { text: PhotoText; codes: PhotoCode[] }
  | { error: string };

let reader: TextReader | undefined;
let assets = '';

async function answer(request: Request): Promise<Reply> {
  try {
    if ('photo' in request) {
      if (!reader) throw new Error('The reader has not started');
      const text = await reader.read(request.photo);
      return { text, codes: await codesIn(request.photo, text) };
    }
    assets = request.assetsUrl;
    reader = await loadReader(assets);
    return { isReady: true };
  } catch (error) {
    return { error: String(error) };
  }
}

/** The text counts more than the codes, so a scanner that does not start is not a problem. */
async function codesIn(photo: ImageBitmap, position: PhotoText): Promise<PhotoCode[]> {
  const canvas = drawPhoto(photo, position);
  try {
    const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
    return await findCodes(context.getImageData(0, 0, canvas.width, canvas.height), assets);
  } catch {
    return [];
  } finally {
    canvas.width = canvas.height = 0;
  }
}

// Runs next to the page, so that the page stays quick while a photo is read.
self.onmessage = async ({ data }: MessageEvent<Request>) => {
  self.postMessage(await answer(data));
};
