import fontkit from '@pdf-lib/fontkit';
import { PDFDocument } from 'pdf-lib';
import { layOutPanel, type PanelFont, type PanelLayout, type PanelPlan } from '../core/fix';
import { checkLabel, type CheckResult, type LabelFacts } from '../core/rules';
import { openArtwork, type ArtworkPage, type TextPart } from './artwork';
import { measureDetail } from './read-label';

const POINTS_PER_MM = 72 / 25.4;

/** Joined letters such as "fi" are left apart, so every letter keeps its own width and name. */
const FEATURES = { liga: false, clig: false, dlig: false, kern: false };

export class PanelError extends Error {
  override name = 'PanelError';
}

export interface Panel {
  pdf: Uint8Array;
  /** The same panel with its letters as shapes, so it needs no font. */
  svg: string;
  widthMm: number;
  heightMm: number;
  /** The finished PDF, opened again. */
  reading: ArtworkPage;
  /** What the rules say about the finished PDF. */
  result: CheckResult;
}

/** Makes a panel, then opens and measures it again. One that would not pass is never returned. */
export async function makePanel(
  plan: PanelPlan,
  packedOn: string,
  widthMm: number,
  fontData: Uint8Array,
): Promise<Panel> {
  if (plan.needs.length > 0) throw new PanelError('Some details are still needed.');
  const font = openFont(fontData);
  const layout = layOutPanel(plan, font, widthMm);
  const pdf = await drawPdf(layout, fontData);

  const artwork = await openArtwork(pdf);
  const reading = await artwork.readPage(1);
  const facts = await measureAgain(plan, layout, reading);
  const result = checkLabel(facts, packedOn);
  const hasFailed =
    result.status !== 'checked' ||
    result.findings.some(({ verdict, field }) => verdict === 'fail' && field !== 'originDot');
  if (hasFailed) {
    await artwork.close();
    throw new PanelError('The finished panel did not pass when it was measured.');
  }
  return {
    pdf,
    svg: drawSvg(plan, layout, font),
    widthMm: layout.widthMm,
    heightMm: layout.heightMm,
    reading,
    result,
  };
}

interface OpenFont extends PanelFont {
  /** The outline of some text in font units, and the units in one type size. */
  outline(text: string): { glyphs: { path: string; x: number }[]; unitsPerEm: number };
}

function openFont(data: Uint8Array): OpenFont {
  const font = fontkit.create(data);
  const { unitsPerEm } = font;
  const glyphsOf = (text: string) => font.layout(text, FEATURES).glyphs;
  const shortest = (letters: string) =>
    Math.min(...glyphsOf(letters).map(({ bbox }) => bbox.maxY - bbox.minY)) / unitsPerEm;
  return {
    widthEm: (text) =>
      glyphsOf(text).reduce((sum, glyph) => sum + glyph.advanceWidth, 0) / unitsPerEm,
    lowercaseEm: shortest('abcdefghijklmnopqrstuvwxyz'),
    digitEm: shortest('0123456789'),
    outline(text) {
      let x = 0;
      const glyphs = glyphsOf(text).map((glyph) => {
        const placed = { path: glyph.path.toSVG(), x };
        x += glyph.advanceWidth;
        return placed;
      });
      return { glyphs, unitsPerEm };
    },
  };
}

async function drawPdf(layout: PanelLayout, fontData: Uint8Array): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle('Label details panel');
  pdf.setCreator('LabelGauge');
  const font = await pdf.embedFont(fontData, { subset: true, features: FEATURES });
  const page = pdf.addPage([layout.widthMm * POINTS_PER_MM, layout.heightMm * POINTS_PER_MM]);
  for (const { text, xMm, baselineMm } of layout.lines) {
    page.drawText(text, {
      x: xMm * POINTS_PER_MM,
      y: (layout.heightMm - baselineMm) * POINTS_PER_MM,
      size: layout.sizeMm * POINTS_PER_MM,
      font,
    });
  }
  return pdf.save();
}

/** Replaces the planned sizes with the ones measured on the finished panel. */
async function measureAgain(
  { facts }: PanelPlan,
  layout: PanelLayout,
  page: ArtworkPage,
): Promise<LabelFacts> {
  const fields: Record<string, unknown> = { ...facts.fields };
  for (const name of new Set(layout.lines.map(({ field }) => field))) {
    const parts = layout.lines
      .filter(({ field }) => field === name)
      .map(({ text, baselineMm }): TextPart => {
        const line = page.lines.find(
          ({ text: printed, box: [, top, , height] }) =>
            printed === text && top < baselineMm && baselineMm < top + height + layout.sizeMm / 2,
        );
        if (!line) throw new PanelError(`The ${name} did not print as planned.`);
        return { line, start: 0, end: text.length };
      });
    const measured = await measureDetail(name, page, 1, parts);
    const field = facts.fields[name];
    if (!measured || field.state !== 'present') throw new PanelError(`No ${name} to measure.`);
    const { letters, evidence, ...extra } = measured;
    fields[name] = { ...field, value: { ...field.value, ...extra }, letters, evidence };
  }
  return { ...facts, fields: fields as unknown as LabelFacts['fields'] };
}

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

function drawSvg({ entries }: PanelPlan, layout: PanelLayout, font: OpenFont): string {
  const { widthMm, heightMm, sizeMm, lines } = layout;
  const [width, height] = [widthMm.toFixed(2), heightMm.toFixed(2)];
  const shapes = lines.map(({ field, text, xMm, baselineMm }) => {
    const { glyphs, unitsPerEm } = font.outline(text);
    const scale = sizeMm / unitsPerEm;
    const outline = glyphs.map(({ path, x }) =>
      moveOutline(path, xMm + x * scale, baselineMm, scale),
    );
    return `<path data-field="${field}" d="${outline.join('')}"/>`;
  });
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}" role="img">`,
    '<title>Label details panel</title>',
    `<desc>${escape(entries.map(({ text }) => text).join('\n'))}</desc>`,
    `<path fill="#fff" d="M0 0H${width}V${height}H0Z"/>`,
    ...shapes,
    '</svg>',
  ].join('\n');
}

/** Moves an outline from font units, where y points up, to millimetres on the page. */
function moveOutline(path: string, x: number, y: number, scale: number): string {
  return path.replace(/([A-Z])([^A-Z]*)/g, (_, command: string, rest: string) => {
    const numbers = rest.match(/-?\d+(?:\.\d+)?/g) ?? [];
    const moved = numbers.map((number, i) =>
      (i % 2 === 0 ? x + Number(number) * scale : y - Number(number) * scale).toFixed(3),
    );
    return command + moved.join(' ');
  });
}
