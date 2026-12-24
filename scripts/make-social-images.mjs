// Makes the pictures shown when a page is shared. Run after changing a title, with:
// npm run social
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(`${root}/${path}`);
const guides = [
  ...read('src/site/guides.ts')
    .toString()
    .matchAll(/slug: '([a-z-]+)',\s+name: '[^']+',\s+title: '([^']+)'/g),
].map(([, slug, title]) => [`src/app/rules/[topic]/${slug}.png`, title]);
if (guides.length === 0) throw new Error('No guides were found');

const pictures = [
  ['src/app/opengraph-image.png', 'Check your pack artwork before you print'],
  ['src/app/tools/unit-price-calculator/opengraph-image.png', 'Unit sale price calculator'],
  ['src/app/tools/label-text-size/opengraph-image.png', 'How small can label text be?'],
  ['src/app/accuracy/opengraph-image.png', 'How often LabelGauge is right'],
  ...guides.map(([path, title]) => [path.replace('src/app/rules/[topic]', 'public/social'), title]),
];

const font = (name, file) =>
  `@font-face{font-family:${name};font-weight:100 900;font-stretch:50% 150%;src:url(data:font/woff2;base64,${read(`node_modules/@fontsource-variable/${file}`).toString('base64')})}`;
const marks = Array.from({ length: 121 }, (_, i) => {
  const height = i % 10 === 0 ? 44 : i % 5 === 0 ? 32 : 20;
  return `<path d="M${i * 10} 70v-${height}"/>`;
}).join('');
const html = (title) => `<!doctype html><meta charset="utf-8"><style>
${font('Display', 'anybody/files/anybody-latin-standard-normal.woff2')}
${font('Text', 'atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2')}
body{margin:0;width:1200px;height:630px;position:relative;background:#fff;color:#000}
svg{display:block;background:#ffe100;border-bottom:6px solid;stroke:#000;stroke-width:3}
h1{margin:64px 72px 0;font:900 88px/1.08 Display;font-stretch:115%;text-wrap:balance}
p{position:absolute;left:72px;right:72px;bottom:52px;margin:0;display:flex;justify-content:space-between;font:600 34px Text}
b{font:900 42px Display;font-stretch:125%}</style>
<svg width="1200" height="70">${marks}</svg><h1>${title}</h1>
<p><b>LabelGauge</b><span>Indian pack label rules, measured in mm</span></p>`;

mkdirSync(`${root}/public/social`, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  for (const [path, title] of pictures) {
    await page.setContent(html(title));
    await page.evaluate(() => document.fonts.ready);
    writeFileSync(`${root}/${path}`, await page.screenshot());
  }
  console.log(`Made ${pictures.length} pictures`);
} finally {
  await browser.close();
}
