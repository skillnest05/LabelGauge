// Copies files that the checker loads only when it needs them, so they come from our own site:
// the extra files pdf.js wants for some PDFs, the font of the corrected panel, and the text reader
// for photos.
import { cpSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
for (const folder of ['wasm', 'iccs', 'cmaps', 'standard_fonts']) {
  cpSync(`${root}/node_modules/pdfjs-dist/${folder}`, `${root}/public/pdfjs/${folder}`, {
    recursive: true,
  });
}
cpSync(
  `${root}/node_modules/@fontsource/lato/files/lato-latin-400-normal.woff`,
  `${root}/public/panel-font.woff`,
);

for (const file of [
  'tesseract.js/dist/worker.min.js',
  'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  'tesseract.js/LICENSE.md',
  'tesseract.js/dist/worker.min.js.LICENSE.txt',
]) {
  cpSync(`${root}/node_modules/${file}`, `${root}/public/ocr/${file.split('/').at(-1)}`);
}
