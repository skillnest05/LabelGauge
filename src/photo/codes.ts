import { prepareZXingModule, readBarcodes, type ReadResult } from 'zxing-wasm/reader';
import type { Corners } from '../core/photo/gauge-card';
import type { Point } from '../core/photo/scale';

export interface PhotoCode {
  text: string;
  isQr: boolean;
  /** Clockwise from the corner where the code begins, in dots. */
  corners: Corners;
}

let preparedFor: string | undefined;

/** Without this, the scanner would load its code from another website. */
function prepare(assetsUrl: string) {
  if (preparedFor === assetsUrl) return;
  preparedFor = assetsUrl;
  prepareZXingModule({
    overrides: { locateFile: (name: string) => `${assetsUrl}${name}` },
    equalityFn: () => false,
  });
}

/** Finds the barcodes of products and QR codes in a picture. The scanner comes from our own site. */
export async function findCodes(picture: ImageData, assetsUrl = '/reader/'): Promise<PhotoCode[]> {
  prepare(assetsUrl);
  const found = await readBarcodes(picture, {
    formats: ['EAN13', 'EAN8', 'UPCA', 'QRCode'],
    maxNumberOfSymbols: 8,
  });
  return found.filter(({ isValid }) => isValid).map(toCode);
}

/** The longest side that is searched. A larger picture only takes longer. */
const LONGEST_SIDE = 3000;

/** Finds the codes in a photo from the camera, whatever its size and format. */
export async function codesInPhoto(photo: Blob, assetsUrl?: string): Promise<PhotoCode[]> {
  const picture = await createImageBitmap(photo);
  const share = Math.min(1, LONGEST_SIDE / Math.max(picture.width, picture.height));
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(picture.width * share)),
    Math.max(1, Math.round(picture.height * share)),
  );
  const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  const dots = context.getImageData(0, 0, canvas.width, canvas.height);
  canvas.width = canvas.height = 0;
  return findCodes(dots, assetsUrl);
}

function toCode({ text, format, position }: ReadResult): PhotoCode {
  const { topLeft, topRight, bottomRight, bottomLeft } = position;
  const at = ({ x, y }: { x: number; y: number }): Point => [x, y];
  return {
    text,
    isQr: format.startsWith('QR'),
    corners: [at(topLeft), at(topRight), at(bottomRight), at(bottomLeft)],
  };
}
