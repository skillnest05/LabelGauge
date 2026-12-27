import { VERDICT_WORDS } from '../components/checker/wording';
import { formatDate, formatDay, formatMoment, rulesUsed } from '../components/dates';
import { historyWords, OUTCOME_WORDS, STATUS_WORDS } from '../components/inspections/words';
import { RULES } from '../core/rules/engine';
import type { CheckResult, LabelFacts, Verdict } from '../core/rules/types';
import { dayOf } from '../inspections/filter';
import { repeatedFailures } from '../inspections/summary';
import type { Inspection, InspectionRow } from '../inspections/types';
import { labelDetails } from './details';
import { excelFile } from './excel';
import { headline, titleOf } from './result-words';
import { wordFile, type Block, type Cell } from './word';

const GROUPS = [
  ['fail', 'Problems'],
  ['review', 'To check by hand'],
  ['pass', 'Passed'],
] as const;

function resultBlocks(result: CheckResult, facts: LabelFacts): Block[] {
  if (result.status !== 'checked') return [{ is: 'text', text: result.reason }];
  const groups = GROUPS.flatMap(([verdict, title]): Block[] => {
    const findings = result.findings.filter((finding) => finding.verdict === verdict);
    if (findings.length === 0) return [];
    const rows = findings.map((finding): (string | Cell)[] => {
      const { message, actual, expected, clause } = finding;
      const compared = [actual && `Found: ${actual}`, expected && `Needs: ${expected}`]
        .filter(Boolean)
        .join('. ');
      return [
        { text: titleOf(finding) },
        { text: message, note: compared || undefined },
        { text: VERDICT_WORDS[verdict as Verdict], tone: verdict },
        clause,
      ];
    });
    return [
      { is: 'heading', text: title },
      {
        is: 'table',
        head: ['Check', 'What we found', 'Result', 'Rule'],
        widths: [27, 42, 14, 17],
        rows,
      },
    ];
  });
  return [
    ...groups,
    {
      is: 'heading',
      text: facts.source === 'listing' ? 'What the listing says' : 'What the label says',
    },
    {
      is: 'table',
      widths: [30, 70],
      rows: labelDetails(facts, result).map(({ label, value }) => [label, value]),
    },
  ];
}

const basis = ({ rulesVersion }: CheckResult): Block => ({
  is: 'note',
  text: `Checked with the Legal Metrology (Packaged Commodities) Rules, 2011, as amended up to ${formatDate(rulesVersion)}.`,
});

/** A saved or unsaved check as a Word file. */
export function checkDocument(name: string, result: CheckResult, facts: LabelFacts) {
  return wordFile(name, [
    { is: 'title', text: headline(result) },
    { is: 'text', text: `${name}, checked against ${rulesUsed(result)}.` },
    ...resultBlocks(result, facts),
    basis(result),
  ]);
}

/** What to write about an inspection, leaving out what is not known. */
export function aboutInspection(item: Inspection): { label: string; value: string }[] {
  return [
    ['Product', item.product],
    ['Maker or brand', item.maker],
    ['Barcode', item.barcode],
    [item.source === 'listing' ? 'Website or app' : 'Shop', item.shop],
    ['Town or district', item.place],
    ['Inspected by', item.inspectorName],
    ['Date', formatDay(item.createdAt)],
    ['Case', STATUS_WORDS[item.status]],
  ].flatMap(([label = '', value]) => (value ? [{ label, value }] : []));
}

/** Says which checks failed on an earlier pack too, or nothing if there are none. */
export function repeatedWords(item: Inspection, others: readonly InspectionRow[]): string {
  const repeated = repeatedFailures(item, others).map(ruleTitle);
  return repeated.length > 0 ? `Failed on an earlier pack too: ${repeated.join(', ')}.` : '';
}

function sameProductBlocks(item: Inspection, others: readonly InspectionRow[]): Block[] {
  if (others.length === 0) return [];
  const repeated = repeatedWords(item, others);
  return [
    { is: 'heading', text: 'Other inspections of this product' },
    ...(repeated ? [{ is: 'text', text: repeated } as const] : []),
    {
      is: 'table',
      head: ['Date', 'Found at', 'Result', 'Failed checks'],
      widths: [18, 30, 16, 36],
      rows: others.map(({ createdAt, shop, place, outcome, failed }) => [
        formatDay(createdAt),
        [shop, place].filter(Boolean).join(', '),
        { text: OUTCOME_WORDS[outcome] },
        failed.map(ruleTitle).join(', '),
      ]),
    },
  ];
}

/** An inspection with its photos and history as a Word file. */
export function inspectionDocument(
  item: Inspection,
  team: string,
  photos: readonly Uint8Array[],
  others: readonly InspectionRow[] = [],
) {
  const { product, result, facts, history } = item;
  return wordFile(`Inspection of ${product}`, [
    { is: 'title', text: headline(result) },
    { is: 'text', text: `Inspection by ${team}, checked against ${rulesUsed(result)}.` },
    {
      is: 'table',
      widths: [30, 70],
      rows: aboutInspection(item).map(({ label, value }) => [label, value]),
    },
    ...resultBlocks(result, facts),
    ...sameProductBlocks(item, others),
    { is: 'heading', text: 'History' },
    {
      is: 'table',
      head: ['When', 'Who', 'What'],
      widths: [28, 22, 50],
      rows: history.map((entry) => [
        formatMoment(entry.at),
        entry.by,
        { text: historyWords(entry), note: entry.text || undefined },
      ]),
    },
    ...(photos.length > 0 ? [{ is: 'heading', text: 'Photos' } as const] : []),
    ...photos.map((data, i): Block => ({
      is: 'photo',
      data,
      description: `Photo ${i + 1} of ${product}`,
    })),
    basis(result),
  ]);
}

const SOURCES = { artwork: 'Artwork', photo: 'Pack', listing: 'Online listing' } as const;
const ruleTitle = (id: string) => RULES.find((rule) => rule.id === id)?.title ?? id;

/** A list of inspections as an Excel file, with a second sheet that has one row per problem. */
export function inspectionsWorkbook(rows: readonly InspectionRow[]) {
  const day = ({ createdAt }: InspectionRow) => ({ day: dayOf(createdAt) });
  return excelFile([
    {
      name: 'Inspections',
      columns: [
        { title: 'Date', width: 13 },
        { title: 'Product', width: 32 },
        { title: 'Maker or brand', width: 30 },
        { title: 'Barcode', width: 16 },
        { title: 'Shop or website', width: 26 },
        { title: 'Town or district', width: 18 },
        { title: 'Checked', width: 15 },
        { title: 'Result', width: 14 },
        { title: 'Problems', width: 11 },
        { title: 'Failed checks', width: 48 },
        { title: 'Case', width: 18 },
        { title: 'Inspector', width: 22 },
      ],
      rows: rows.map((row) => [
        day(row),
        row.product,
        row.maker,
        row.barcode ?? '',
        row.shop,
        row.place,
        SOURCES[row.source],
        OUTCOME_WORDS[row.outcome],
        row.failed.length,
        row.failed.map(ruleTitle).join(', '),
        STATUS_WORDS[row.status],
        row.inspectorName,
      ]),
    },
    {
      name: 'Problems',
      columns: [
        { title: 'Date', width: 13 },
        { title: 'Failed check', width: 36 },
        { title: 'Rule', width: 24 },
        { title: 'Product', width: 32 },
        { title: 'Maker or brand', width: 30 },
        { title: 'Town or district', width: 18 },
      ],
      rows: rows.flatMap((row) =>
        row.failed.map((id) => [
          day(row),
          ruleTitle(id),
          RULES.find((rule) => rule.id === id)?.clause ?? '',
          row.product,
          row.maker,
          row.place,
        ]),
      ),
    },
  ]);
}

/** A file name that every system accepts, such as "hair-oil-200-ml.docx". */
export function fileNameFor(name: string, extension: string): string {
  const plain = name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  return `${plain || 'label-check'}.${extension}`;
}

export { EXCEL_TYPE } from './excel';
export { WORD_TYPE } from './word';
