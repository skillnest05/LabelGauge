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
  ['src/app/opengraph-image.png', 'See through your label before you print it'],
  ['src/app/tools/unit-price-calculator/opengraph-image.png', 'Unit sale price calculator'],
  ['src/app/tools/label-text-size/opengraph-image.png', 'How small can label text be?'],
  ['src/app/accuracy/opengraph-image.png', 'How often LabelGauge is right'],
  ...guides.map(([path, title]) => [path.replace('src/app/rules/[topic]', 'public/social'), title]),
];

const font = read(
  'node_modules/@fontsource-variable/geologica/files/geologica-latin-wght-normal.woff2',
).toString('base64');
const art = read('src/components/site/pack-art.tsx').toString();
const name = [...art.slice(0, art.indexOf(';')).matchAll(/'([^']+)'/g)]
  .map(([, part]) => part)
  .join('');
const lines = [
  [6, 74, 28, 4],
  [43, 73, 30, 3],
  [43, 79, 25, 3.5],
  [6, 91, 62, 3],
  [6, 97, 50, 3],
  [6, 106, 56, 3],
];
const bars = (fill) =>
  lines.map(([x, y, w, h]) => `<path d="M${x} ${y}h${w}v${h}h-${w}z" fill="${fill}"/>`).join('');
const outlines = lines
  .map(
    ([x, y, w, h], i) =>
      `<rect x="${x - 1.5}" y="${y - 1.5}" width="${w + 3}" height="${h + 3}" rx="1" fill="none" stroke="${i === 1 || i === 2 ? '#c80067' : '#08703f'}"/>`,
  )
  .join('');
const sheet = (content, style) => `<svg viewBox="0 0 80 120" style="${style}">${content}</svg>`;
const html = (title) => `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Geologica;font-weight:100 900;src:url(data:font/woff2;base64,${font})}
body{margin:0;width:1200px;height:630px;position:relative;overflow:hidden;background:radial-gradient(75% 95% at 72% 46%,#fff,#f3f9ff 45%,#d3e2f0);color:#1d2733;font-family:Geologica}
h1{position:absolute;left:64px;top:64px;width:640px;margin:0;font-weight:320;font-size:76px;line-height:1.08;letter-spacing:-.045em;text-wrap:balance}
p{position:absolute;left:64px;bottom:52px;margin:0;font-size:26px;color:#43566a}
b{display:block;margin-bottom:4px;font-size:38px;font-weight:600;letter-spacing:-.03em;color:#1d2733}
.films{position:absolute;left:775px;top:180px;width:270px;height:405px;transform:rotateX(56deg) rotateZ(-38deg);transform-style:preserve-3d}
.films svg{position:absolute;inset:0;width:100%;border-radius:10px;box-shadow:inset 0 0 0 1.5px #fffc}</style>
<h1>${title}</h1><p><b>LabelGauge</b>Indian pack label rules, measured in mm</p>
<div class="films">${sheet(`<path d="M0 0h80v120H0z" fill="#fff"/><path d="M0 0h80v68H0z" fill="#1f3fae"/><circle cx="59" cy="46" r="19" fill="#ffd21f"/><circle cx="59" cy="46" r="13.3" fill="#fff"/><circle cx="59" cy="46" r="8.2" fill="#ff5a3c"/><path d="M0 56q14.5-10 29 0t29 0q11.5-7 22-3v15H0z" fill="#7fd6ff"/><path d="${name}" fill="#fff"/>${bars('#1d2733')}`, 'box-shadow:-24px 32px 60px -6px #2d527a8c')}
${sheet('', 'background:#009fe33d;transform:translateZ(80px)')}
${sheet(`<path d="${name}" fill="#c80067"/>${bars('#c80067')}`, 'background:#d6006f2b;transform:translateZ(150px)')}
${sheet(outlines, 'background:linear-gradient(135deg,#ffffff9e,#ffffff38);transform:translateZ(220px)')}</div>`;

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
