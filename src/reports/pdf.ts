import { PDFDocument, rgb, type PDFFont, type PDFPage, type RGB } from 'pdf-lib';
import { fontReader } from './font-reader';
import { FOOTER, TONE_COLOURS, type Block, type Cell } from './blocks';

/** The font files. Lato has no Hindi and no sign for rupees, so those come from Noto. */
export interface ReportFonts {
  latin: { regular: Uint8Array; bold: Uint8Array };
  hindi: { regular: Uint8Array; bold: Uint8Array };
}

export const PDF_TYPE = 'application/pdf';

const POINTS_PER_MM = 72 / 25.4;
/** A4 with margins of 20 mm, in points. */
const [WIDTH, HEIGHT] = [595.28, 841.89];
const MARGIN = 20 * POINTS_PER_MM;
const PAGE_WIDTH = WIDTH - 2 * MARGIN;
const FOOT = MARGIN + 6;
const LINE_HEIGHT = 1.35;
const CELL_SIDE = 5;
const CELL_TOP = 4;

const colour = (hex: string): RGB => {
  const [red, green, blue] = [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  return rgb(red as number, green as number, blue as number);
};
const INK = colour('1D2733');
const SOFT = colour(TONE_COLOURS.soft);
const RULE = colour('C3D1DF');

type Weight = 'regular' | 'bold';

interface Look {
  size: number;
  weight: Weight;
  colour: RGB;
}

const LOOKS = {
  title: { size: 21, weight: 'bold', colour: INK },
  heading: { size: 13.5, weight: 'bold', colour: INK },
  text: { size: 10.5, weight: 'regular', colour: INK },
  cell: { size: 9.5, weight: 'regular', colour: INK },
  head: { size: 9.5, weight: 'bold', colour: INK },
  note: { size: 8.5, weight: 'regular', colour: SOFT },
} as const satisfies Record<string, Look>;

/** Letters that share a font. */
interface Run {
  text: string;
  font: PDFFont;
  width: number;
}

interface Line {
  runs: Run[];
  look: Look;
}

const heightOf = (lines: readonly Line[]) =>
  lines.reduce((total, { look }) => total + look.size * LINE_HEIGHT, 0);

/** Splits text into lines that fit, with a font that has every letter. */
type Setter = (text: string, look: Look, width: number) => Line[];

async function setterFor(pdf: PDFDocument, fonts: ReportFonts): Promise<Setter> {
  pdf.registerFontkit(fontReader);
  // Joined letters such as "fi" are left apart, so that the text can be searched and copied.
  const features = { liga: false, clig: false, dlig: false };
  const latin = (data: Uint8Array) => pdf.embedFont(data, { subset: true, features });
  const hindi = (data: Uint8Array) => pdf.embedFont(data, { subset: true });
  const pairs: Record<Weight, PDFFont[]> = {
    regular: [await latin(fonts.latin.regular), await hindi(fonts.hindi.regular)],
    bold: [await latin(fonts.latin.bold), await hindi(fonts.hindi.bold)],
  };
  const letters = new Map(
    Object.values(pairs).flatMap((pair) =>
      pair.map((font) => [font, new Set(font.getCharacterSet())] as const),
    ),
  );

  const runsOf = (text: string, { size, weight }: Look): Run[] => {
    const parts: { text: string; font: PDFFont }[] = [];
    for (const letter of text.normalize('NFC')) {
      const code = letter.codePointAt(0) as number;
      const font = pairs[weight].find((option) => letters.get(option)?.has(code));
      const last = parts.at(-1);
      // Signs that join Hindi letters stay with them.
      const isJoiner = code === 0x200c || code === 0x200d;
      if (last && (isJoiner || last.font === font)) last.text += letter;
      else parts.push({ text: font ? letter : '?', font: font ?? (pairs[weight][0] as PDFFont) });
    }
    return parts.map((part) => ({
      ...part,
      width: part.font.widthOfTextAtSize(part.text, size),
    }));
  };
  const widthOf = (runs: Run[]) => runs.reduce((total, { width }) => total + width, 0);

  return (text, look, width) =>
    text.split(/\r?\n/).flatMap((paragraph) => {
      const lines: Line[] = [];
      let current = '';
      const finish = () => {
        lines.push({ runs: runsOf(current, look), look });
        current = '';
      };
      const fits = (words: string) => widthOf(runsOf(words, look)) <= width;
      for (const word of paragraph.split(/[^\S\u00a0]+/).filter(Boolean)) {
        const longer = current ? `${current} ${word}` : word;
        if (fits(longer)) {
          current = longer;
          continue;
        }
        if (current) finish();
        // A web address can be wider than its column.
        for (const letter of new Intl.Segmenter('hi').segment(word)) {
          if (current && !fits(current + letter.segment)) finish();
          current += letter.segment;
        }
      }
      if (current || lines.length === 0) finish();
      return lines;
    });
}

/** Writes a report as an A4 file with real text, so that it can be searched, copied and printed. */
export async function pdfFile(
  title: string,
  blocks: readonly Block[],
  fonts: ReportFonts,
): Promise<Uint8Array<ArrayBuffer>> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title, { showInWindowTitleBar: true });
  pdf.setCreator('LabelGauge');
  pdf.setProducer('LabelGauge');
  pdf.setLanguage('en-IN');
  const set = await setterFor(pdf, fonts);

  let page: PDFPage = pdf.addPage([WIDTH, HEIGHT]);
  let y = HEIGHT - MARGIN;
  const turnPage = () => {
    page = pdf.addPage([WIDTH, HEIGHT]);
    y = HEIGHT - MARGIN;
  };
  const makeRoom = (height: number) => {
    if (y - height < FOOT && y < HEIGHT - MARGIN) turnPage();
  };
  const draw = (lines: readonly Line[], left: number, top: number) => {
    let at = top;
    for (const { runs, look } of lines) {
      let x = left;
      for (const { text, font, width } of runs) {
        page.drawText(text, { x, y: at - look.size, size: look.size, font, color: look.colour });
        x += width;
      }
      at -= look.size * LINE_HEIGHT;
    }
  };
  const rule = () =>
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: WIDTH - MARGIN, y },
      thickness: 0.6,
      color: RULE,
    });

  const drawText = (text: string, look: Look, after: number) => {
    for (const line of set(text, look, PAGE_WIDTH)) {
      makeRoom(heightOf([line]));
      draw([line], MARGIN, y);
      y -= heightOf([line]);
    }
    y -= after;
  };

  const drawTable = ({ head, widths, rows }: Extract<Block, { is: 'table' }>) => {
    const total = widths.reduce((sum, width) => sum + width, 0);
    const columns = widths.map((width) => (width / total) * PAGE_WIDTH);
    const inColumn = (text: string, look: Look, column: number) =>
      set(text, look, (columns[column] as number) - 2 * CELL_SIDE);
    const cellLines = (item: string | Cell, column: number): Line[] => {
      const { text, tone, note }: Cell = typeof item === 'string' ? { text: item } : item;
      const look: Look = tone ? { ...LOOKS.head, colour: colour(TONE_COLOURS[tone]) } : LOOKS.cell;
      return [...inColumn(text, look, column), ...(note ? inColumn(note, LOOKS.note, column) : [])];
    };
    const drawRow = (cells: Line[][]) => {
      let x = MARGIN;
      for (const [i, lines] of cells.entries()) {
        draw(lines, x + CELL_SIDE, y - CELL_TOP);
        x += columns[i] as number;
      }
      y -= Math.max(...cells.map(heightOf)) + 2 * CELL_TOP;
      rule();
    };
    const heading = head?.map((text, i) => inColumn(text, LOOKS.head, i));
    const start = () => {
      rule();
      if (heading) drawRow(heading);
    };
    const tall = (cells: Line[][]) => Math.max(...cells.map(heightOf)) + 2 * CELL_TOP;
    const headHeight = heading ? tall(heading) : 0;
    const mostOnPage = HEIGHT - MARGIN - FOOT - headHeight - 2 * CELL_TOP;

    const all = rows.map((row) => row.map(cellLines));
    makeRoom(headHeight + Math.min(tall(all[0] ?? [[]]), mostOnPage));
    start();
    for (const row of all) {
      // A row stays on one page, unless it is taller than a page.
      for (let rest = row; rest.some((lines) => lines.length > 0);) {
        const part = rest.map((lines) => firstLines(lines, mostOnPage));
        if (y - tall(part) < FOOT) {
          turnPage();
          start();
        }
        drawRow(part);
        rest = rest.map((lines, i) => lines.slice(part[i]?.length));
      }
    }
    y -= 10;
  };

  const drawPhoto = async ({ data, description }: Extract<Block, { is: 'photo' }>) => {
    const image = await pdf.embedJpg(data);
    // Fits two upright photos on a page.
    const { width, height } = image.scaleToFit(150 * POINTS_PER_MM, 110 * POINTS_PER_MM);
    makeRoom(height + 24);
    page.drawImage(image, { x: MARGIN, y: y - height, width, height });
    y -= height + 4;
    drawText(description, LOOKS.note, 10);
  };

  for (const block of blocks) {
    switch (block.is) {
      case 'table':
        drawTable(block);
        break;
      case 'photo':
        await drawPhoto(block);
        break;
      case 'heading':
        // Not alone at the foot of a page.
        makeRoom(90);
        y -= 8;
        drawText(block.text, LOOKS.heading, 4);
        break;
      default:
        drawText(block.text, LOOKS[block.is], block.is === 'title' ? 2 : 6);
    }
  }

  const pages = pdf.getPages();
  for (const [i, each] of pages.entries()) {
    page = each;
    draw(set(FOOTER, LOOKS.note, PAGE_WIDTH), MARGIN, MARGIN - 6);
    const number = set(`Page ${i + 1} of ${pages.length}`, LOOKS.note, PAGE_WIDTH);
    const width = number[0]?.runs.reduce((sum, run) => sum + run.width, 0) ?? 0;
    draw(number, WIDTH - MARGIN - width, MARGIN - 6);
  }
  return new Uint8Array(await pdf.save());
}

/** As many lines as fit in this height. */
function firstLines(lines: Line[], most: number): Line[] {
  let height = 0;
  const end = lines.findIndex((line) => (height += heightOf([line])) > most);
  return end === -1 ? lines : lines.slice(0, Math.max(1, end));
}
