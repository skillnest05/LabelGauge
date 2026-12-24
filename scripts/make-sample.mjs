// Makes public/sample-label.pdf, a made-up pack with mistakes for LabelGauge to find.
// Run with: npm run sample
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('..', import.meta.url));
const face = (name, pkg, file, css = '') => {
  const bytes = readFileSync(`${root}/node_modules/${pkg}/files/${file}`).toString('base64');
  return `@font-face{font-family:${name};src:url(data:font/woff2;base64,${bytes});${css}}`;
};

const html = `<!doctype html><meta charset="utf-8"><style>
${face('Brand', '@fontsource/oswald', 'oswald-latin-700-normal.woff2')}
${face('Text', '@fontsource/noto-sans', 'noto-sans-latin-400-normal.woff2', 'font-weight:400')}
${face('Text', '@fontsource/noto-sans', 'noto-sans-latin-700-normal.woff2', 'font-weight:700')}
${face('Rupee', '@fontsource/noto-sans', 'noto-sans-latin-ext-400-normal.woff2')}
@page{size:81mm 121mm;margin:0}
body{margin:0;width:80mm;height:120mm;position:relative;overflow:hidden;background:#fff;
  font:3mm/1.35 Text,Rupee;-webkit-print-color-adjust:exact}
div,svg{position:absolute;white-space:nowrap}
</style>
<svg width="80mm" height="68mm" viewBox="0 0 80 68" style="left:0;top:0">
  <rect width="80" height="68" fill="#1f3fae"/>
  <circle cx="61" cy="47" r="21" fill="#ffd21f"/>
  <circle cx="61" cy="47" r="15" fill="#fff"/>
  <circle cx="61" cy="47" r="9.5" fill="#ff5a3c"/>
  <path d="M0 58 Q14.5 49 29 58 T58 58 T87 58 V68 H0Z" fill="#7fd6ff"/>
</svg>
<div style="left:6mm;top:5mm;font:16mm/1 Brand;color:#fff">Vashmo</div>
<div style="left:6.4mm;top:24mm;font-size:4.2mm;font-weight:700;color:#ffd21f">Dishwash Powder</div>
<div style="left:6.4mm;top:31mm;color:#fff">Cuts grease in cold water.<br>Kind to hands and steel.</div>
<div style="left:6mm;top:72mm;font-size:3.6mm">Net Qty: 500 g</div>
<div style="left:43mm;top:72mm;font-size:1.8mm">MRP: ₹125.00 (Incl. of all taxes)</div>
<div style="left:43mm;top:76mm">USP: ₹0.35 per g</div>
<div style="left:43mm;top:81.5mm">Mfg. Date: 11/2026</div>
<div style="left:6mm;top:81.5mm">Batch No. V1126</div>
<div style="left:6mm;top:90mm">Manufactured by: Vashmo Home Care Pvt. Ltd.,<br>14 Residency Road, Bengaluru,<br>Karnataka 560025</div>
<div style="left:6mm;top:104mm">Customer Care: 14 Residency Road,<br>Bengaluru 560025. Phone: 1800 000 4567</div>
<div style="left:6mm;top:114.5mm;font-size:2mm">Sample artwork by LabelGauge. Not a real product.</div>`;

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({
    viewport: { width: 302, height: 454 },
    deviceScaleFactor: 2,
  });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  const printed = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  // Chrome rounds page sizes, so the page is made a little too large and then cut to size.
  const pdf = await PDFDocument.load(printed);
  const [sheet] = pdf.getPages();
  const [width, height] = [80, 120].map((mm) => (mm * 72) / 25.4);
  const top = sheet.getHeight();
  sheet.setMediaBox(0, top - height, width, height);
  sheet.setCropBox(0, top - height, width, height);
  pdf.setTitle('LabelGauge sample label');
  writeFileSync(`${root}/public/sample-label.pdf`, await pdf.save());
  if (process.argv[2]) await page.screenshot({ path: process.argv[2] });
} finally {
  await browser.close();
}
