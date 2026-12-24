// Draws the accuracy labels as PDFs of 10 pages, and labels.json with the answers.
// Run with: npm run fixtures
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { labels } from './labels.mjs';

const here = (name) => fileURLToPath(new URL(name, import.meta.url));
const FONTS = {
  sans: 'noto-sans/files/noto-sans-latin-400-normal',
  notoSerif: 'noto-serif/files/noto-serif-latin-400-normal',
  condensed: 'oswald/files/oswald-latin-400-normal',
  rupee: 'noto-sans/files/noto-sans-latin-ext-400-normal',
  hindi: 'noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal',
};
const faces = Object.entries(FONTS).map(([name, file]) => {
  const bytes = readFileSync(here(`../../node_modules/@fontsource/${file}.woff`));
  return `@font-face{font-family:${name};src:url(data:font/woff;base64,${bytes.toString('base64')})}`;
});

const PER_FILE = 10;
const files = Array.from({ length: Math.ceil(labels.length / PER_FILE) }, (_, i) =>
  labels.slice(i * PER_FILE, (i + 1) * PER_FILE),
);
const browser = await chromium.launch({ channel: 'chrome' });
try {
  await Promise.all(
    files.map(async (group, i) => {
      const page = await browser.newPage();
      const sizes = group.map(
        ({ size: [width, height] }, n) =>
          `@page p${n}{size:${width}mm ${height}mm;margin:0} section:nth-of-type(${n + 1}){page:p${n}}`,
      );
      await page.setContent(`<!doctype html><meta charset="utf-8"><style>${faces.join('')}
        ${sizes.join('\n')}
        body{margin:0} section{overflow:hidden;box-sizing:border-box}
        p{line-height:1.3;font-synthesis:none}</style>${group.map(({ html }) => html).join('')}`);
      await page.evaluate(() => document.fonts.ready);
      const spills = await page.evaluate(() =>
        [...document.querySelectorAll('section')].map((s) => s.scrollHeight > s.clientHeight + 1),
      );
      spills.forEach((isTooLong, n) => {
        if (isTooLong) throw new Error(`The text does not fit on ${group[n].id}`);
      });
      const options = { preferCSSPageSize: true, printBackground: true };
      writeFileSync(here(`labels-${i + 1}.pdf`), await page.pdf(options));
      if (process.argv[2]) {
        await page.screenshot({ path: `${process.argv[2]}/acc-${i + 1}.png`, fullPage: true });
      }
    }),
  );
} finally {
  await browser.close();
}
const answers = labels.map((label, i) => {
  const { html, ...rest } = label;
  if (!html) throw new Error(`${label.id} is empty`);
  return { ...rest, file: Math.floor(i / PER_FILE) + 1, page: (i % PER_FILE) + 1 };
});
writeFileSync(here('labels.json'), `${JSON.stringify(answers, null, 2)}\n`);
console.log(`Drew ${labels.length} labels`);
