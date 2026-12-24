// Makes the test label PDFs and packs.json. Run with: npm run fixtures
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import practice from './practice.mjs';
import unseen from './unseen.mjs';

const here = (name) => fileURLToPath(new URL(name, import.meta.url));
const FONTS = {
  sans: ['noto-sans', 'noto-sans-latin-400-normal'],
  sansBold: ['noto-sans', 'noto-sans-latin-700-normal'],
  notoSerif: ['noto-serif', 'noto-serif-latin-400-normal'],
  condensed: ['oswald', 'oswald-latin-400-normal'],
  // These two hold the rupee sign, which is missing from the plain Latin files.
  rupee: ['noto-sans', 'noto-sans-latin-ext-400-normal'],
  rupeeBold: ['noto-sans', 'noto-sans-latin-ext-700-normal'],
  hindi: ['noto-sans-devanagari', 'noto-sans-devanagari-devanagari-400-normal'],
  hindiBold: ['noto-sans-devanagari', 'noto-sans-devanagari-devanagari-700-normal'],
};
const faces = Object.entries(FONTS).map(([name, [pkg, file]]) => {
  const bytes = readFileSync(here(`../../../node_modules/@fontsource/${pkg}/files/${file}.woff`));
  return `@font-face{font-family:${name};src:url(data:font/woff;base64,${bytes.toString('base64')})}`;
});

/** Mixes up the order in which the pieces are drawn, the same way every time. */
function scramble(html) {
  const pieces = html.split(/(?=<div )/);
  return pieces
    .map((piece, i) => [(i * 7 + 3) % pieces.length, i, piece])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .map(([, , piece]) => piece)
    .join('');
}

const PAGES_PER_FILE = 10;
const labels = [
  ...practice.map((label) => ({ ...label, set: 'practice' })),
  ...unseen.map((label) => ({ ...label, set: 'unseen' })),
];
const files = [];
for (const label of labels) {
  const last = files.at(-1);
  if (!last || last.set !== label.set || last.pages.length + label.pages.length > PAGES_PER_FILE) {
    files.push({ set: label.set, name: `packs-${files.length + 1}.pdf`, pages: [] });
  }
  const file = files.at(-1);
  label.file = file.name;
  label.pageNumbers = label.pages.map((_, i) => file.pages.length + i + 1);
  file.pages.push(...label.pages.map((page) => (label.scrambled ? scramble(page) : page)));
}

const browser = await chromium.launch({ channel: 'chrome' });
try {
  await Promise.all(
    files.map(async ({ name, pages }) => {
      const page = await browser.newPage();
      await page.setContent(`<!doctype html><meta charset="utf-8"><style>
        ${faces.join('\n')}
        @page{size:120mm 90mm;margin:0} body{margin:0;font-family:sans,rupee,hindi}
        section{position:relative;width:120mm;height:90mm;overflow:hidden;break-after:page}
        section:last-child{break-after:auto}
        div{position:absolute;line-height:1.35;font-synthesis:none}
        </style>${pages.map((html) => `<section>${html}</section>`).join('')}`);
      await page.evaluate(() => document.fonts.ready);
      const options = { preferCSSPageSize: true, printBackground: true };
      writeFileSync(here(name), await page.pdf(options));
      if (process.argv[2])
        await page.screenshot({ path: `${process.argv[2]}/${name}.png`, fullPage: true });
    }),
  );
} finally {
  await browser.close();
}

const answers = labels.map(({ id, set, file, pageNumbers, facts }) => ({
  id,
  set,
  file,
  pages: pageNumbers,
  facts,
}));
writeFileSync(here('packs.json'), `${JSON.stringify(answers, null, 2)}\n`);
console.log(`Wrote ${labels.length} labels in ${files.length} files`);
