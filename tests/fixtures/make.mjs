// Makes the test PDFs and truth.json. Run with: npm run fixtures
// The true sizes come from the original font files, never from LabelGauge's own measuring code.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pdfLibFontkit from '@pdf-lib/fontkit';
import * as fontkit from 'fontkit';
import {
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFString,
  StandardFonts,
  cmyk,
  degrees,
  rgb,
} from 'pdf-lib';
import { chromium } from 'playwright';

const here = (name) => fileURLToPath(new URL(name, import.meta.url));
const fontFile = (pkg, file) =>
  readFileSync(here(`../../node_modules/@fontsource/${pkg}/files/${file}.woff`));

const FONTS = {
  sans: ['noto-sans', 'noto-sans-latin-400-normal'],
  sansBold: ['noto-sans', 'noto-sans-latin-700-normal'],
  // Not called "serif", which CSS keeps for the computer's own font.
  notoSerif: ['noto-serif', 'noto-serif-latin-400-normal'],
  thin: ['lato', 'lato-latin-100-normal'],
  condensed: ['oswald', 'oswald-latin-400-normal'],
  hindi: ['noto-sans-devanagari', 'noto-sans-devanagari-devanagari-400-normal'],
  hindiBold: ['noto-sans-devanagari', 'noto-sans-devanagari-devanagari-700-normal'],
};
const fonts = Object.fromEntries(
  Object.entries(FONTS).map(([key, [pkg, file]]) => {
    const bytes = fontFile(pkg, file);
    return [key, { bytes, kit: fontkit.create(bytes) }];
  }),
);

const round = (value) => Math.round(value * 1e5) / 1e5;

function glyphSize(font, char, emMm, stretch = 1) {
  const { kit } = fonts[font];
  const { minX, maxX, minY, maxY } = kit.glyphForCodePoint(char.codePointAt(0)).path.bbox;
  const scale = emMm / kit.unitsPerEm;
  return { char, heightMm: (maxY - minY) * scale, widthMm: (maxX - minX) * scale * stretch };
}

/** The expected answer for one piece of text. `letters` limits it to plain letters in Hindi. */
function truth({ font, text, emMm, letters = text, halfLetter, stretch = 1, outline = 0 }) {
  const sizes = [...letters].filter((c) => c.trim()).map((c) => glyphSize(font, c, emMm, stretch));
  if (halfLetter) {
    const [glyph] = fonts[font].kit.layout(halfLetter.in).glyphs;
    const { minX, maxX, minY, maxY } = glyph.path.bbox;
    const scale = emMm / fonts[font].kit.unitsPerEm;
    const size = { heightMm: (maxY - minY) * scale, widthMm: (maxX - minX) * scale };
    sizes.push({ char: halfLetter.letter, ...size });
  }
  for (const size of sizes) {
    size.heightMm += outline;
    size.widthMm += outline;
  }
  const shortest = (pattern) => {
    const heights = sizes.filter(({ char }) => pattern.test(char)).map((size) => size.heightMm);
    return heights.length ? round(Math.min(...heights)) : undefined;
  };
  const narrowest = (pattern) => {
    const [first] = sizes
      .filter(({ char }) => pattern.test(char))
      .sort((a, b) => a.widthMm / a.heightMm - b.widthMm / b.heightMm);
    return first && { widthMm: round(first.widthMm), heightMm: round(first.heightMm) };
  };
  return {
    digitsMm: shortest(/[0-9]/),
    capitalsMm: shortest(/[A-Z]/),
    lowercaseMm: shortest(/[a-z]/),
    otherScriptsMm: shortest(/[क-हअ-औ०-९]/),
    narrowest: narrowest(/[02-9A-HJ-Z]/),
    narrowestOther: narrowest(/[a-hkm-zक-हअ-औ०२-९]/),
  };
}

function luminance([r, g, b]) {
  const [lr, lg, lb] = [r, g, b].map((v) =>
    v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}
function contrast(a, b) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return round((high + 0.05) / (low + 0.05));
}

const BLACK = [0, 0, 0];
const WHITE = [255, 255, 255];

// Each page of labels.pdf is 120 x 90 mm. x and y are the top left of the text box, in mm.
const pages = [
  // Fonts and sizes
  [
    { id: 'sans-1mm', font: 'sans', text: '10234', emMm: 1.4, x: 5, y: 5 },
    { id: 'sans-2.5mm', font: 'sans', text: 'MRP Rs 125.00', emMm: 3.5, x: 5, y: 10 },
    { id: 'sans-6mm', font: 'sans', text: 'Net 500 g', emMm: 8.4, x: 5, y: 16 },
    { id: 'bold', font: 'sansBold', text: 'Batch 7Q26', emMm: 3, x: 5, y: 30 },
    { id: 'serif', font: 'notoSerif', text: 'Packed in Pune 411001', emMm: 3, x: 5, y: 36 },
    { id: 'thin', font: 'thin', text: 'Thin Lettering 2026', emMm: 3, x: 5, y: 42 },
    { id: 'condensed', font: 'condensed', text: 'Condensed HEADS 389', emMm: 3, x: 5, y: 48 },
    { id: 'crowded-1', font: 'sans', text: 'Mfd by Kaveri 14', emMm: 2.5, x: 5, y: 56 },
    { id: 'crowded-2', font: 'sans', text: 'Residency Rd 56', emMm: 2.5, x: 5, y: 58 },
    { id: 'crowded-3', font: 'sans', text: 'Bengaluru 0025', emMm: 2.5, x: 5, y: 60 },
    {
      id: 'touching',
      font: 'sans',
      text: 'HUB8806',
      emMm: 4,
      x: 5,
      y: 66,
      css: 'letter-spacing:-0.16em',
    },
    {
      id: 'spaced',
      font: 'sans',
      text: 'WIDE 442',
      emMm: 3,
      x: 5,
      y: 74,
      css: 'letter-spacing:0.1em',
    },
  ],
  // Colours and backgrounds
  [
    { id: 'red-on-white', colour: [200, 0, 0], on: WHITE },
    { id: 'white-on-blue', colour: WHITE, on: [0, 40, 120] },
    { id: 'yellow-on-white', colour: [255, 230, 0], on: WHITE },
    { id: 'grey-on-grey', colour: [150, 150, 150], on: [170, 170, 170] },
    { id: 'green-on-red', colour: [0, 128, 0], on: [200, 0, 0] },
    { id: 'black-on-yellow', colour: BLACK, on: [255, 220, 0] },
    { id: 'white-on-photo', colour: WHITE, photo: 'dark' },
    { id: 'white-on-busy-photo', colour: WHITE, photo: 'busy' },
  ].map((item, i) => ({
    font: 'sansBold',
    text: `Colour ${i + 2}4680`,
    emMm: 4,
    x: 8,
    y: 6 + i * 10,
    ...item,
  })),
  // Turned, stretched and slanted
  [
    {
      id: 'turned-90',
      font: 'sans',
      text: 'Turned 90',
      emMm: 3.5,
      x: 60,
      y: 10,
      css: 'transform:rotate(90deg)',
    },
    {
      id: 'turned-30',
      font: 'sans',
      text: 'Slope 30',
      emMm: 3.5,
      x: 10,
      y: 10,
      css: 'transform:rotate(30deg)',
    },
    {
      id: 'upside-down',
      font: 'sans',
      text: 'Flipped 180',
      emMm: 3.5,
      x: 10,
      y: 35,
      css: 'transform:rotate(180deg)',
    },
    {
      id: 'half-size',
      font: 'sans',
      text: 'Halved 50',
      emMm: 7,
      x: 10,
      y: 45,
      css: 'transform:scale(.5)',
      scale: 0.5,
    },
    {
      id: 'squeezed',
      font: 'sans',
      text: 'Squeezed 238',
      emMm: 4,
      x: 10,
      y: 58,
      css: 'transform:scaleX(.5)',
      stretch: 0.5,
    },
    {
      id: 'slanted',
      font: 'sans',
      text: 'HE 74',
      emMm: 4,
      x: 10,
      y: 70,
      css: 'transform:skewX(-12deg)',
      heightOnly: true,
    },
  ],
  // Hindi. `letters` lists plain letters whose shape does not change when joined.
  [
    { id: 'hindi-word', font: 'hindi', text: 'कमल', emMm: 4, x: 8, y: 6 },
    { id: 'hindi-digits', font: 'hindi', text: '५०० २३४', emMm: 4, x: 8, y: 16 },
    {
      id: 'hindi-vowel-signs',
      font: 'hindi',
      text: 'नीलगिरी साबुन',
      letters: 'नलगरसब',
      emMm: 4,
      x: 8,
      y: 26,
    },
    { id: 'hindi-joined', font: 'hindi', text: 'शुद्ध मात्रा', letters: 'शम', emMm: 4, x: 8, y: 36 },
    {
      id: 'hindi-bold',
      font: 'hindiBold',
      text: 'अधिकतम मूल्य',
      letters: 'अधकतम',
      halfLetter: { letter: 'ल', in: 'ल्य' },
      emMm: 5,
      x: 8,
      y: 46,
      colour: WHITE,
      on: [160, 0, 0],
    },
    { id: 'hindi-small', font: 'hindi', text: 'निर्माता', letters: 'नम', emMm: 2, x: 8, y: 60 },
  ],
];

// Text turned into plain shapes, as many designers do before printing.
const shapes = [
  {
    id: 'shapes-black',
    font: 'sans',
    text: 'NET 500',
    emMm: 5,
    x: 8,
    y: 20,
    colour: BLACK,
    on: WHITE,
  },
  {
    id: 'shapes-white',
    font: 'sansBold',
    text: 'MRP 240',
    emMm: 4,
    x: 8,
    y: 35,
    colour: WHITE,
    on: [0, 90, 60],
  },
  {
    id: 'shapes-dotted',
    font: 'sans',
    text: 'Mini 8%',
    emMm: 5,
    x: 8,
    y: 50,
    colour: [180, 0, 0],
    on: WHITE,
  },
];

const mm = (value) => `${value}mm`;
const css = ([r, g, b]) => `rgb(${r},${g},${b})`;

function shapeSvg({ font, text, emMm, x, y, colour, on }) {
  const { kit } = fonts[font];
  const scale = emMm / kit.unitsPerEm;
  let pen = 0;
  const paths = [...text].map((char) => {
    const glyph = kit.glyphForCodePoint(char.codePointAt(0));
    const path = `<path transform="translate(${x + pen} ${y}) scale(${scale} ${-scale})" d="${glyph.path.toSVG()}"/>`;
    pen += glyph.advanceWidth * scale;
    return path;
  });
  const area = [x - 1, y - emMm, pen + 2, emMm * 1.3];
  const [ax, ay, aw, ah] = area;
  const back = `<rect x="${ax - 1}" y="${ay - 1}" width="${aw + 2}" height="${ah + 2}" fill="${css(on)}"/>`;
  return { area: area.map(round), svg: `${back}<g fill="${css(colour)}">${paths.join('')}</g>` };
}

async function makeLabels() {
  const faces = Object.entries(fonts).map(
    ([key, { bytes }]) =>
      `@font-face{font-family:${key};src:url(data:font/woff;base64,${bytes.toString('base64')})}`,
  );
  const drawn = shapes.map((shape) => ({ shape, ...shapeSvg(shape) }));
  const html = `<!doctype html><meta charset="utf-8"><style>
    ${faces.join('\n')}
    @page{size:120mm 90mm;margin:0} body{margin:0}
    section{position:relative;width:120mm;height:90mm;overflow:hidden;break-after:page}
    section:last-child{break-after:auto}
    span{position:absolute;white-space:pre;line-height:1.3;font-synthesis:none;font-kerning:none}
    </style>
    ${pages
      .map(
        (cases) =>
          `<section>${cases
            .map((c) => {
              const back = c.photo
                ? `background:url(${c.photo});`
                : c.on
                  ? `background:${css(c.on)};`
                  : '';
              const pad = c.on || c.photo ? 'padding:1mm 2mm;' : '';
              return `<span id="${c.id}" style="left:${mm(c.x)};top:${mm(c.y)};font:${mm(c.emMm)} ${c.font};line-height:1.3;color:${css(c.colour ?? BLACK)};${back}${pad}${c.css ?? ''}">${c.text}</span>`;
            })
            .join('')}</section>`,
      )
      .join('')}
    <section><svg width="120mm" height="90mm" viewBox="0 0 120 90">${drawn.map((d) => d.svg).join('')}</svg></section>`;

  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage();
    // Repeatable "photos": noise that is dark everywhere, or anything from black to white.
    const [dark, busy] = await page.evaluate(() =>
      [70, 255].map((brightest) => {
        const canvas = Object.assign(document.createElement('canvas'), { width: 160, height: 40 });
        const ctx = canvas.getContext('2d');
        let seed = 7;
        for (let y = 0; y < 40; y += 4)
          for (let x = 0; x < 160; x += 4) {
            const part = () => ((seed = (seed * 16807) % 2147483647) % (brightest + 1)) | 0;
            ctx.fillStyle = `rgb(${part()},${part()},${part()})`;
            ctx.fillRect(x, y, 4, 4);
          }
        return canvas.toDataURL('image/png');
      }),
    );
    await page.setContent(
      html.replace('url(dark)', `url(${dark})`).replace('url(busy)', `url(${busy})`),
    );
    await page.evaluate(() => document.fonts.ready);
    writeFileSync(
      here('labels.pdf'),
      await page.pdf({ preferCSSPageSize: true, printBackground: true }),
    );
  } finally {
    await browser.close();
  }

  return [
    ...pages.flatMap((cases, i) =>
      cases.map((c) => ({
        file: 'labels.pdf',
        page: i + 1,
        id: c.id,
        text: c.text,
        letters: truth({ ...c, emMm: c.emMm * (c.scale ?? 1) }),
        ...(c.heightOnly && { heightOnly: true }),
        ...(c.on && { contrast: contrast(c.colour ?? BLACK, c.on) }),
        ...(c.photo && { photo: c.photo }),
      })),
    ),
    ...drawn.map(({ shape, area }) => ({
      file: 'labels.pdf',
      page: pages.length + 1,
      id: shape.id,
      text: shape.text,
      area,
      letters: truth(shape),
      contrast: contrast(shape.colour, shape.on),
    })),
  ];
}

const PT = 72 / 25.4;

/** A second PDF from different software, with the awkward features Chrome does not write. */
async function makeTricky() {
  const doc = await PDFDocument.create();
  doc.registerFontkit(pdfLibFontkit);
  const embed = (key) => doc.embedFont(fonts[key].bytes, { subset: true });
  const sans = await embed('sans');
  const bold = await embed('sansBold');
  const helvetica = await doc.embedFont(StandardFonts.Helvetica);
  const size = 3.5 * PT;
  const expect = (text, font = 'sans', emMm = 3.5, extra = {}) => ({
    text,
    letters: truth({ font, text, emMm, ...extra }),
  });
  const cases = [];
  const add = (page, id, details) => cases.push({ file: 'tricky.pdf', page, id, ...details });

  // Page 1: colour spaces, invisible text, a font that is not embedded, hidden and shown layers.
  const one = doc.addPage([120 * PT, 90 * PT]);
  const at = (y) => ({ x: 10 * PT, y: (90 - y) * PT, size });
  one.drawText('Ink 100K 20', { ...at(10), font: sans, color: cmyk(0, 0, 0, 1) });
  add(1, 'cmyk', expect('Ink 100K 20'));
  one.drawText('Missing Font 77', { ...at(20), font: helvetica });
  add(1, 'not-embedded', { text: 'Missing Font 77', unmeasurable: 'font-not-embedded' });
  one.drawText('Covered 88', { ...at(30), font: bold });
  one.drawRectangle({ x: 8 * PT, y: 59 * PT, width: 40 * PT, height: 4 * PT, color: rgb(1, 1, 1) });
  add(1, 'covered', { ...expect('Covered 88', 'sansBold'), contrast: 1 });

  const layer = (name) =>
    doc.context.register(doc.context.obj({ Type: 'OCG', Name: PDFString.of(name) }));
  const hiddenLayer = layer('Dieline');
  const shownLayer = layer('Print');
  doc.catalog.set(
    PDFName.of('OCProperties'),
    doc.context.obj({
      OCGs: [hiddenLayer, shownLayer],
      D: { ON: [shownLayer], OFF: [hiddenLayer], Order: [hiddenLayer, shownLayer] },
    }),
  );
  one.node
    .normalizedEntries()
    .Resources.set(
      PDFName.of('Properties'),
      doc.context.obj({ Hidden: hiddenLayer, Shown: shownLayer }),
    );
  const raw = (page, code) => {
    const stream = doc.context.register(doc.context.flateStream(code));
    page.node.addContentStream(stream);
  };
  const fontName = (page, font) => page.node.newFontDictionary(font.name, font.ref).toString();
  const shown = (text) => `${sans.encodeText(text).toString()} Tj`;
  const f1 = fontName(one, sans);
  const line = (y) => `1 0 0 1 ${10 * PT} ${(90 - y) * PT} Tm`;
  raw(
    one,
    `/OC /Hidden BDC BT ${f1} ${size} Tf ${line(40)} ${shown('Hidden Layer 11')} ET EMC
     /OC /Shown BDC BT ${f1} ${size} Tf ${line(48)} ${shown('Shown Layer 22')} ET EMC
     BT ${f1} ${size} Tf 3 Tr ${line(56)} ${shown('Invisible 33')} ET
     q BT 0 Tr ${f1} ${size} Tf 60 Tz 1 Tc ${line(64)} ${shown('Narrow 44')} ET Q
     q BT 0 Tr ${f1} 1 Tf ${size} 0 0 ${size} ${10 * PT} ${18 * PT} Tm 1.4 TL ${shown('First 55')} T* ${shown('Second 66')} ET Q`,
  );
  // Letters with an outline: 0.2 mm in their own colour, then 0.2 mm in white on a green box.
  one.drawRectangle({
    x: 62 * PT,
    y: 44 * PT,
    width: 50 * PT,
    height: 10 * PT,
    color: rgb(0, 0.6, 0.2),
  });
  const right = (y) => `1 0 0 1 ${66 * PT} ${(90 - y) * PT} Tm`;
  raw(
    one,
    `q 0 g 0 G ${0.2 * PT} w BT 2 Tr ${f1} ${size} Tf ${right(52)} ${shown('HEFT 11')} ET Q
     q 0 g 1 G ${0.2 * PT} w BT 2 Tr ${f1} ${size} Tf ${right(40)} ${shown('FELT 17')} ET Q`,
  );
  // Flat-topped letters only, because pointed corners stick out further than the line is wide.
  add(1, 'bold-by-outline', { ...expect('HEFT 11', 'sans', 3.5, { outline: 0.2 }), contrast: 21 });
  add(1, 'white-outline', {
    ...expect('FELT 17', 'sans', 3.5, { outline: -0.2 }),
    contrast: contrast([0, 0, 0], [0, 153, 51]),
  });
  add(1, 'shown-layer', expect('Shown Layer 22'));
  add(1, 'hidden-layer', { text: 'Hidden Layer 11', absent: true });
  add(1, 'invisible', { text: 'Invisible 33', absent: true });
  add(1, 'horizontal-scale', expect('Narrow 44', 'sans', 3.5, { stretch: 0.6 }));
  add(1, 'size-in-matrix', expect('First 55'));
  add(1, 'next-line', expect('Second 66'));

  // Page 2: page turned, cropped away from the origin, and drawn at double units.
  const two = doc.addPage([160 * PT, 120 * PT]);
  two.setCropBox(20 * PT, 10 * PT, 120 * PT, 90 * PT);
  two.setRotation(degrees(90));
  two.node.set(PDFName.of('UserUnit'), PDFNumber.of(2));
  two.drawText('Turned Page 99', { x: 30 * PT, y: 30 * PT, size, font: sans });
  add(2, 'page-setup', {
    ...expect('Turned Page 99', 'sans', 7),
    // Turned a quarter clockwise at 2x, 20 mm up the crop box becomes 40 mm from the left.
    baselineXMm: 40,
    pageMm: [180, 240],
  });

  // Page 3: artwork placed as an object inside another object, each with its own scale.
  const art = await PDFDocument.create();
  art.registerFontkit(pdfLibFontkit);
  const artPage = art.addPage([60 * PT, 30 * PT]);
  const artFont = await art.embedFont(fonts.sans.bytes, { subset: true });
  artPage.drawText('Placed 246', { x: 5 * PT, y: 10 * PT, size, font: artFont });
  const [placed] = await doc.embedPdf(await art.save());
  const three = doc.addPage([120 * PT, 90 * PT]);
  three.drawPage(placed, { x: 10 * PT, y: 20 * PT, xScale: 1.5, yScale: 1.5 });
  add(3, 'placed-artwork', expect('Placed 246', 'sans', 5.25));

  // Page 4: a scan, with no text at all.
  doc.addPage([120 * PT, 90 * PT]).drawRectangle({ x: 50, y: 50, width: 90, height: 40 });

  if (!(one.node.Resources() instanceof PDFDict)) throw new Error('resources were not written');
  writeFileSync(here('tricky.pdf'), await doc.save());
  return cases;
}

const cases = [...(await makeLabels()), ...(await makeTricky())];
writeFileSync(here('truth.json'), `${JSON.stringify(cases, null, 2)}\n`);
console.log(`Wrote ${cases.length} cases`);
