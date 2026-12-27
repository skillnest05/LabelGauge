// Copies files that the checker loads only when it needs them, so they come from our own site:
// the extra files pdf.js wants for some PDFs, the fonts of the corrected panel and of PDF reports, and
// the text reader for photos.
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

for (const weight of [400, 700]) {
  for (const [font, script] of [
    ['lato', 'latin'],
    ['noto-sans-devanagari', 'devanagari'],
  ]) {
    cpSync(
      `${root}/node_modules/@fontsource/${font}/files/${font}-${script}-${weight}-normal.woff`,
      `${root}/public/report-fonts/${script}-${weight}.woff`,
    );
  }
}

// The two PaddleOCR models are part of this project. The engine that runs them is a package.
cpSync(`${root}/models/pp-ocrv6-small`, `${root}/public/reader`, { recursive: true });
for (const file of [
  'ort.wasm.min.mjs',
  'ort-wasm-simd-threaded.mjs',
  'ort-wasm-simd-threaded.wasm',
]) {
  cpSync(`${root}/node_modules/onnxruntime-web/dist/${file}`, `${root}/public/reader/${file}`);
}
// The scanner for barcodes and for the card that shows real sizes.
cpSync(
  `${root}/node_modules/zxing-wasm/dist/reader/zxing_reader.wasm`,
  `${root}/public/reader/zxing_reader.wasm`,
);
cpSync(`${root}/node_modules/zxing-wasm/LICENSE`, `${root}/public/reader/LICENSE-zxing-wasm`);
