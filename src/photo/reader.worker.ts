import { loadReader, type PhotoText, type TextReader } from './reader';

/** The page sends where the files are, and then photos one by one. */
export type Request = { assetsUrl: string } | { photo: ImageBitmap };
export type Reply = { isReady: true } | { text: PhotoText } | { error: string };

let reader: TextReader | undefined;

async function answer(request: Request): Promise<Reply> {
  try {
    if ('photo' in request) {
      if (!reader) throw new Error('The reader has not started');
      return { text: await reader.read(request.photo) };
    }
    reader = await loadReader(request.assetsUrl);
    return { isReady: true };
  } catch (error) {
    return { error: String(error) };
  }
}

// Runs next to the page, so that the page stays quick while a photo is read.
self.onmessage = async ({ data }: MessageEvent<Request>) => {
  self.postMessage(await answer(data));
};
