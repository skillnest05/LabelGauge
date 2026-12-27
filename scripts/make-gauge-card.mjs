// Makes public/gauge-card.pdf, the printed card that gives a photo its real sizes. Its measures must
// match GAUGE_CARD in src/core/photo/gauge-card.ts. Run with: npm run gauge-card
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { chromium } from 'playwright';
import { writeBarcode } from 'zxing-wasm/writer';

const root = fileURLToPath(new URL('..', import.meta.url));
const [WIDTH, HEIGHT, LEFT, SQUARE] = [85.6, 54, 6, 30];
const font = (weight) =>
  `@font-face{font-family:Text;font-weight:${weight};src:url(data:font/woff2;base64,${readFileSync(
    `${root}/node_modules/@fontsource/lato/files/lato-latin-${weight}-normal.woff2`,
  ).toString('base64')})}`;

// A high level of repair, because a thumb or a shine may cover a part of it.
const { symbol } = await writeBarcode('https://labelgauge.vercel.app/gauge-card#30mm', {
  format: 'QRCode',
  ecLevel: 'M',
});
const { data, width: count } = symbol;
let modules = '';
for (let y = 0; y < count; y++) {
  for (let x = 0; x < count; x++) {
    if (data[y * count + x] === 0) modules += `M${x} ${y}h1v1h-1z`;
  }
}

const ruler = Array.from({ length: 81 }, (_, mm) => {
  const long = mm % 10 === 0 ? 4 : mm % 5 === 0 ? 3 : 2;
  const number = mm % 10 === 0 ? `<text x="${mm}" y="6.6">${mm}</text>` : '';
  return `<path d="M${mm} 0v${long}"/>${number}`;
}).join('');
const card = `<section>
  <svg class="square" viewBox="0 0 ${count} ${count}"><path d="${modules}"/></svg>
  <h2>LabelGauge card</h2>
  <p>Hold it flat beside the small print, on the same side of the pack, and take one photo of both.</p>
  <p>The square is 30 mm wide.</p>
  <svg class="ruler" viewBox="-2.8 0 ${WIDTH} 8">${ruler}</svg>
</section>`;
const html = `<!doctype html><meta charset="utf-8"><title>LabelGauge card</title><style>
${font(400)}${font(700)}
@page{size:A4;margin:0}
*{margin:0;box-sizing:border-box}
body{padding:20mm 22mm;font:4.2mm/1.45 Text;color:#1d2733;-webkit-print-color-adjust:exact}
h1{font-size:8mm;line-height:1.2}
ol{padding-left:6mm;margin:5mm 0 8mm}
li{padding-left:1.5mm;margin-top:1.5mm}
.check{display:block;width:100mm;height:5mm;margin-top:2mm}
.check path{fill:none;stroke:#000;stroke-width:.3}
section{position:relative;width:${WIDTH}mm;height:${HEIGHT}mm;margin-bottom:8mm;outline:.2mm dashed #7b8794;background:#fff}
section>*{position:absolute}
.square{left:${LEFT}mm;top:${LEFT}mm;width:${SQUARE}mm;height:${SQUARE}mm;shape-rendering:crispEdges}
h2{left:42mm;top:5mm;font-size:4.6mm}
section p{left:42mm;width:40mm;font-size:2.9mm;line-height:1.4}
section p:first-of-type{top:13mm}
section p:last-of-type{top:31.5mm}
.ruler{left:0;bottom:0;width:${WIDTH}mm;height:8mm;transform:none}
.ruler path{stroke:#000;stroke-width:.15}
.ruler text{font:2.2px Text;text-anchor:middle}
</style>
<h1>Your card for measuring letters</h1>
<ol>
  <li>Print this page at 100%, or “actual size”. Do not let the printer fit it to the page.</li>
  <li>Lay a ruler on this line. It must be exactly 100 mm long.
    <svg class="check" viewBox="0 0 100 5"><path d="M.15 0v5M.15 2.5h99.7M99.85 0v5"/></svg></li>
  <li>Cut out a card. Matt paper is best, because it does not shine.</li>
</ol>
${card}${card}
<p>Made by SKILLNEST. labelgauge.vercel.app/gauge-card</p>`;

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  const pdf = await PDFDocument.load(
    await page.pdf({ preferCSSPageSize: true, printBackground: true }),
  );
  if (pdf.getPageCount() !== 1) throw new Error('The card must fit on one page');
  pdf.setTitle('LabelGauge card for measuring letters');
  writeFileSync(`${root}/public/gauge-card.pdf`, await pdf.save());
} finally {
  await browser.close();
}
