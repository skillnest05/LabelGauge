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

// The two PaddleOCR models are part of this project. The engine that runs them is a package.
cpSync(`${root}/models/pp-ocrv6-small`, `${root}/public/reader`, { recursive: true });
for (const file of [
  'ort.wasm.min.mjs',
  'ort-wasm-simd-threaded.mjs',
  'ort-wasm-simd-threaded.wasm',
]) {
  cpSync(`${root}/node_modules/onnxruntime-web/dist/${file}`, `${root}/public/reader/${file}`);
}
