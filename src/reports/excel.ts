import { contentTypes, OFFICE, relationships, xml, XML_START } from './xml';
import { zip } from './zip';

export interface Sheet {
  name: string;
  /** Widths are in letters. */
  columns: { title: string; width: number }[];
  /** `{ day }` becomes a real date, so that Excel can sort and group it. */
  rows: (string | number | { day: string })[][];
}

export const EXCEL_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const SHEET = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
const DAY = 86_400_000;
/** The most letters that Excel allows in one cell. */
const MOST_LETTERS = 32_767;
const STYLE = { head: 1, day: 2, text: 3 };

/** Writes a workbook with a filter on each column. */
export function excelFile(sheets: readonly Sheet[]): Uint8Array<ArrayBuffer> {
  return zip([
    {
      path: '[Content_Types].xml',
      data: contentTypes([
        ['/xl/workbook.xml', `${SHEET}.sheet.main+xml`],
        ['/xl/styles.xml', `${SHEET}.styles+xml`],
        ...sheets.map((_, i): [string, string] => [
          `/xl/worksheets/sheet${i + 1}.xml`,
          `${SHEET}.worksheet+xml`,
        ]),
      ]),
    },
    {
      path: '_rels/.rels',
      data: relationships([
        { id: 'rId1', type: `${OFFICE}/officeDocument`, target: 'xl/workbook.xml' },
      ]),
    },
    {
      path: 'xl/_rels/workbook.xml.rels',
      data: relationships([
        { id: 'styles', type: `${OFFICE}/styles`, target: 'styles.xml' },
        ...sheets.map((_, i) => ({
          id: `sheet${i + 1}`,
          type: `${OFFICE}/worksheet`,
          target: `worksheets/sheet${i + 1}.xml`,
        })),
      ]),
    },
    {
      path: 'xl/workbook.xml',
      data: `${XML_START}<workbook xmlns="${MAIN}" xmlns:r="${OFFICE}"><sheets>${sheets
        .map(
          ({ name }, i) => `<sheet name="${xml(name)}" sheetId="${i + 1}" r:id="sheet${i + 1}"/>`,
        )
        .join('')}</sheets><definedNames>${sheets
        .map(
          (sheet, i) =>
            `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xml(sheet.name)}'!${rangeOf(sheet, '$')}</definedName>`,
        )
        .join('')}</definedNames></workbook>`,
    },
    { path: 'xl/styles.xml', data: STYLES },
    ...sheets.map((sheet, i) => ({
      path: `xl/worksheets/sheet${i + 1}.xml`,
      data: worksheet(sheet),
    })),
  ]);
}

/** "A" for the first column, "AA" for the 27th. */
export function columnName(index: number): string {
  const last = String.fromCharCode(65 + (index % 26));
  return index < 26 ? last : columnName(Math.floor(index / 26) - 1) + last;
}

const rangeOf = ({ columns, rows }: Sheet, fixed = '') =>
  `${fixed}A${fixed}1:${fixed}${columnName(columns.length - 1)}${fixed}${rows.length + 1}`;

function worksheet(sheet: Sheet): string {
  const cell = (value: Sheet['rows'][number][number], row: number, column: number) => {
    const place = `r="${columnName(column)}${row}"`;
    if (typeof value === 'number') return `<c ${place}><v>${value}</v></c>`;
    if (typeof value === 'object') {
      // Excel counts days from 30 December 1899.
      const days = (Date.parse(`${value.day}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / DAY;
      return `<c ${place} s="${STYLE.day}"><v>${days}</v></c>`;
    }
    if (value === '') return '';
    // Text is marked as text, so that something like "=1+1" is never worked out as a formula.
    const text = xml(value.slice(0, MOST_LETTERS));
    const look = row === 1 ? STYLE.head : STYLE.text;
    return `<c ${place} s="${look}" t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
  };
  const line = (values: Sheet['rows'][number], i: number) =>
    `<row r="${i + 1}">${values.map((value, column) => cell(value, i + 1, column)).join('')}</row>`;
  return `${XML_START}<worksheet xmlns="${MAIN}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${sheet.columns
    .map(({ width }, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`)
    .join('')}</cols><sheetData>${[sheet.columns.map(({ title }) => title), ...sheet.rows]
    .map(line)
    .join(
      '',
    )}</sheetData><autoFilter ref="${rangeOf(sheet)}"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`;
}

const STYLES = `${XML_START}<styleSheet xmlns="${MAIN}"><numFmts count="1"><numFmt numFmtId="164" formatCode="d\\ mmm\\ yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDCF1FB"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="164" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf><xf applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs></styleSheet>`;
