import * as fontkit from 'fontkit';
import type { PDFDocument } from 'pdf-lib';

type Fontkit = Parameters<PDFDocument['registerFontkit']>[0];

interface Subset {
  encode(): Uint8Array;
}

/**
 * The library for PDFs was written for an older fontkit, which cannot join Hindi letters without a
 * missing helper. This one can, and only gives the finished font in another way.
 */
export const fontReader = {
  create(data: Uint8Array) {
    const font = fontkit.create(data as never) as unknown as { createSubset(): Subset };
    const createSubset = font.createSubset.bind(font);
    font.createSubset = () => {
      const subset = createSubset();
      return Object.assign(subset, { encodeStream: () => asStream(() => subset.encode()) });
    };
    return font;
  },
} as unknown as Fontkit;

function asStream(encode: () => Uint8Array) {
  const stream = {
    on(event: string, tell: (data?: Uint8Array) => void) {
      if (event === 'data') tell(encode());
      if (event === 'end') tell();
      return stream;
    },
  };
  return stream;
}
