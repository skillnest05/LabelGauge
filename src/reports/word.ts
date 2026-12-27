import { contentTypes, OFFICE, relationships, xml, XML_START } from './xml';
import { zip } from './zip';

export type Tone = 'fail' | 'review' | 'pass' | 'soft';

/** A piece of a report. */
export type Block =
  | { is: 'title' | 'heading' | 'text' | 'note'; text: string }
  | { is: 'table'; head?: string[]; widths: number[]; rows: (string | Cell)[][] }
  | { is: 'photo'; data: Uint8Array; description: string };

export interface Cell {
  text: string;
  tone?: Tone;
  /** A smaller line below. */
  note?: string | undefined;
}

export const WORD_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const MAIN = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const DRAWING = 'http://schemas.openxmlformats.org/drawingml/2006';
const WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
/** A4 with margins of 20 mm leaves this much width, in twentieths of a point. */
const PAGE_WIDTH = 9638;
const EMU_PER_MM = 36_000;
const COLOURS: Record<Tone, string> = {
  fail: 'C80067',
  review: '6B5D00',
  pass: '08703F',
  soft: '43566A',
};

/** Writes a report that opens in Word, LibreOffice and Google Docs, where it can be edited. */
export function wordFile(title: string, blocks: readonly Block[]): Uint8Array<ArrayBuffer> {
  const photos = blocks.filter((block) => block.is === 'photo');
  const body = blocks
    .map((block) => {
      if (block.is === 'table') return table(block);
      if (block.is === 'photo') return photo(block, photos.indexOf(block) + 1);
      const style = { title: 'Title', heading: 'Heading1', text: '', note: 'Note' }[block.is];
      return paragraph(block.text, style);
    })
    .join('');
  return zip([
    {
      path: '[Content_Types].xml',
      data: contentTypes(
        [
          ['/word/document.xml', `${WORD}.document.main+xml`],
          ['/word/styles.xml', `${WORD}.styles+xml`],
          ['/word/footer1.xml', `${WORD}.footer+xml`],
          ['/docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml'],
        ],
        '<Default Extension="jpeg" ContentType="image/jpeg"/>',
      ),
    },
    {
      path: '_rels/.rels',
      data: relationships([
        { id: 'rId1', type: `${OFFICE}/officeDocument`, target: 'word/document.xml' },
        {
          id: 'rId2',
          type: 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties',
          target: 'docProps/core.xml',
        },
      ]),
    },
    {
      path: 'docProps/core.xml',
      data: `${XML_START}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xml(title)}</dc:title><dc:creator>LabelGauge</dc:creator></cp:coreProperties>`,
    },
    {
      path: 'word/_rels/document.xml.rels',
      data: relationships([
        { id: 'styles', type: `${OFFICE}/styles`, target: 'styles.xml' },
        { id: 'footer', type: `${OFFICE}/footer`, target: 'footer1.xml' },
        ...photos.map((_, i) => ({
          id: `photo${i + 1}`,
          type: `${OFFICE}/image`,
          target: `media/photo${i + 1}.jpeg`,
        })),
      ]),
    },
    { path: 'word/styles.xml', data: STYLES },
    {
      path: 'word/footer1.xml',
      data: `${XML_START}<w:ftr xmlns:w="${MAIN}"><w:p><w:pPr><w:pStyle w:val="Note"/></w:pPr><w:r><w:t xml:space="preserve">Made with LabelGauge. A checking aid, not legal advice. Page </w:t></w:r><w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>`,
    },
    {
      path: 'word/document.xml',
      data: `${XML_START}<w:document xmlns:w="${MAIN}" xmlns:r="${OFFICE}" xmlns:wp="${DRAWING}/wordprocessingDrawing" xmlns:a="${DRAWING}/main" xmlns:pic="${DRAWING}/picture"><w:body>${body}<w:sectPr><w:footerReference w:type="default" r:id="footer"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    },
    ...photos.map(({ data }, i) => ({ path: `word/media/photo${i + 1}.jpeg`, data })),
  ]);
}

function run(text: string, format = ''): string {
  const lines = text
    .split(/\r?\n/)
    .map((line) => `<w:t xml:space="preserve">${xml(line)}</w:t>`)
    .join('<w:br/>');
  return `<w:r>${format && `<w:rPr>${format}</w:rPr>`}${lines}</w:r>`;
}

const paragraph = (text: string, style = '', format = '') =>
  `<w:p>${style && `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>`}${run(text, format)}</w:p>`;

function table({ head, widths, rows }: Extract<Block, { is: 'table' }>): string {
  const total = widths.reduce((sum, width) => sum + width, 0);
  const columns = widths.map((width) => Math.round((width / total) * PAGE_WIDTH));
  const cell = (content: string, column: number) =>
    `<w:tc><w:tcPr><w:tcW w:w="${columns[column]}" w:type="dxa"/></w:tcPr>${content}</w:tc>`;
  const line = (item: string | Cell, column: number) => {
    if (typeof item === 'string') return cell(paragraph(item, 'Cell'), column);
    const format = item.tone ? `<w:b/><w:color w:val="${COLOURS[item.tone]}"/>` : '';
    const note = item.note ? paragraph(item.note, 'Note') : '';
    return cell(paragraph(item.text, 'Cell', format) + note, column);
  };
  const heading =
    head &&
    `<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>${head
      .map((text, i) => cell(paragraph(text, 'Cell', '<w:b/>'), i))
      .join('')}</w:tr>`;
  // Word needs a paragraph between a table and whatever follows it.
  return `<w:tbl><w:tblPr><w:tblStyle w:val="Lines"/><w:tblW w:w="${PAGE_WIDTH}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblLook w:val="0420" w:firstRow="${head ? 1 : 0}" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>${columns
    .map((width) => `<w:gridCol w:w="${width}"/>`)
    .join('')}</w:tblGrid>${heading ?? ''}${rows
    .map((row) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${row.map(line).join('')}</w:tr>`)
    .join('')}</w:tbl>${paragraph('', 'Note')}`;
}

function photo({ data, description }: Extract<Block, { is: 'photo' }>, number: number): string {
  const { width, height } = jpegSize(data) ?? { width: 4, height: 3 };
  // Fits two upright photos on a page.
  const mm = Math.min(150 / width, 110 / height);
  const [cx, cy] = [width, height].map((side) => Math.round(side * mm * EMU_PER_MM));
  const name = `<wp:docPr id="${number}" name="Photo ${number}" descr="${xml(description)}"/>`;
  return `<w:p><w:pPr><w:keepNext/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/>${name}<a:graphic><a:graphicData uri="${DRAWING}/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${number}" name="photo${number}.jpeg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="photo${number}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>${paragraph(description, 'Note')}`;
}

/** Reads the size of a JPEG from its start. */
export function jpegSize(data: Uint8Array): { width: number; height: number } | undefined {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let at = 2;
  while (at + 9 < data.length && data[at] === 0xff) {
    const kind = data[at + 1] as number;
    // The frame header. C4, C8 and CC in this range mean other things.
    if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind)) {
      const [height, width] = [view.getUint16(at + 5), view.getUint16(at + 7)];
      return width > 0 && height > 0 ? { width, height } : undefined;
    }
    at += 2 + view.getUint16(at + 2);
  }
  return undefined;
}

const style = (id: string, name: string, paragraphs: string, letters: string) =>
  `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr>${paragraphs}</w:pPr><w:rPr>${letters}</w:rPr></w:style>`;
const LINE = 'w:val="single" w:sz="4" w:space="0" w:color="C3D1DF"';
const STYLES = `${XML_START}<w:styles xmlns:w="${MAIN}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Nirmala UI"/><w:color w:val="1D2733"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-IN" w:bidi="hi-IN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>${style(
  'Title',
  'Title',
  '<w:spacing w:after="60"/>',
  '<w:sz w:val="44"/><w:szCs w:val="44"/>',
)}${style(
  'Heading1',
  'heading 1',
  '<w:keepNext/><w:spacing w:before="280" w:after="100"/><w:outlineLvl w:val="0"/>',
  '<w:b/><w:sz w:val="28"/><w:szCs w:val="28"/>',
)}${style(
  'Note',
  'Note',
  '<w:spacing w:after="60"/>',
  '<w:color w:val="43566A"/><w:sz w:val="19"/><w:szCs w:val="19"/>',
)}${style('Cell', 'Cell', '<w:spacing w:before="50" w:after="50"/>', '')}<w:style w:type="table" w:styleId="Lines"><w:name w:val="Lines"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblBorders><w:top ${LINE}/><w:bottom ${LINE}/><w:insideH ${LINE}/></w:tblBorders></w:tblPr></w:style></w:styles>`;
