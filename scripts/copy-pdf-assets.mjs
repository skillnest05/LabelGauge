// Copies files that the checker loads only when it needs them, so they come from our own site:
// the extra files pdf.js wants for some PDFs, and the font of the corrected panel.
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
