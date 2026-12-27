import { FULL_DATE } from '../rules/some-products';
import {
  below,
  centredBelow,
  flowOf,
  joinFlows,
  partsOf,
  printed,
  rightOf,
  type Flow,
  type Row,
} from './layout';
import type { Suggestion } from './find';

type Words = Suggestion<{ text: string }>;

const NUMBER = String.raw`\d+(?:[.,]\d+)?`;
const LENGTH_UNIT = String.raw`(?:mm|cms?|m|mtrs?|met(?:er|re)s?|inch(?:es)?|in|ft|feet|मिमी|सेमी|मीटर)\.?(?!\p{L}|\p{M})`;
/** Which side a number is, such as "(L)" or "W". */
const SIDE = String.raw`(?:\s*(?:\(\s*[lwhbdt]\s*\)|[lwhbdt](?!\p{L})))?`;
const BY = String.raw`\s*(?:[x×*]|by)\s*`;
const SIZES = String.raw`${NUMBER}\s*(?:${LENGTH_UNIT})?${SIDE}(?:${BY}${NUMBER}\s*(?:${LENGTH_UNIT})?${SIDE}){1,2}`;
/** "90 x 150 cm", or "90 cm (L) x 150 cm (W)". One of the numbers needs a unit. */
const SEVERAL_LENGTHS = new RegExp(String.raw`(?<![\p{L}\d.,])${SIZES}`, 'giu');
const HAS_UNIT = new RegExp(String.raw`\d\s*${LENGTH_UNIT}`, 'iu');

const SIZE_CAPTION = new RegExp(
  String.raw`(?:^|[.;|,]\s*|(?<!\p{L})(?:product|pack|finished|sheet|bag|open|overall|approx\.?)\s+)(?:dimensions?|size|length|width|height)(?!\p{L})(?:\s*\([^)]{1,12}\))?[\s:=–-]*`,
  'giu',
);
const LENGTHS_NEXT = new RegExp(
  String.raw`^\s*(?:approx\.?\s*)?(?:${SIZES}|${NUMBER}\s*${LENGTH_UNIT}${SIDE})`,
  'iu',
);

const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
const DATE = String.raw`(?:${FULL_DATE.source}|${MONTH}[\s./,-]*(?:20)?\d{2}(?!\d)|(?<!\d)(?:0?[1-9]|1[0-2])\s?[/.-]\s?(?:20)?\d{2}(?![\d/.-]))`;
const COUNT = String.raw`(?:\d{1,3}|one|two|three|four|five|six|nine|twelve|eighteen|twenty[ -]?four|thirty[ -]?six)`;
const FROM_WHEN = String.raw`\s+(?:from|of|after)\s+(?:the\s+)?(?:(?:date|month|day)\s+(?:of\s+)?)?(?:the\s+)?(?:mfg|mfd|manufactur\p{L}*|pack\p{L}*|pkg|pkd|import\p{L}*)\.?(?:\s*date)?`;
const PERIOD = String.raw`${COUNT}\s*(?:days?|weeks?|months?|years?)(?!\p{L})(?:${FROM_WHEN})?`;
const BEST_BEFORE =
  /(?<!\p{L})(?:best\s*before|use\s*(?:before|by)|expiry(?:\s*date)?|expires?(?:\s*on)?|exp\.?(?:\s*date|\s*dt)?|bbd?)(?!\p{L})(?:\s*(?:date|end))?/giu;
const WHEN = new RegExp(
  String.raw`^[\s\p{P}\p{S}]*(?:(?:on|date|is|within|end)[\s\p{P}]*)?(?:${DATE}|${PERIOD})`,
  'iu',
);

/** The words from `start` to `end`, on one line. */
function words(flow: Flow, start: number, end: number, isGuess: boolean): Words {
  const text = printed(flow, start, end).replace(/\s+/g, ' ').trim();
  return { value: { text }, parts: partsOf(flow, start, end), isGuess };
}

/** The rest of a line, also with the line beside it or below it. */
function flowsAfter(row: Row, start: number, rows: Row[]): Flow[] {
  const own = flowOf(row, start);
  const nearby = [rightOf(row, rows), below(row, rows), centredBelow(row, rows)];
  const near = nearby.filter((other) => other !== undefined);
  return [own, ...near.map((other) => joinFlows(own, flowOf(other, 0)))];
}

/** The size of the product, such as "Size: 90 x 150 cm". Without a caption it is only a guess. */
export function findDimensions(rows: Row[]): Words[] {
  const captioned = rows.flatMap((row) =>
    [...row.plain.text.matchAll(SIZE_CAPTION)].flatMap((caption) => {
      const lead = caption[0].length;
      for (const flow of flowsAfter(row, caption.index, rows)) {
        const lengths = LENGTHS_NEXT.exec(flow.text.slice(lead));
        if (!lengths || !HAS_UNIT.test(lengths[0])) continue;
        const start = lead + (/^\s*/.exec(lengths[0])?.[0].length ?? 0);
        return [words(flow, start, lead + lengths[0].length, false)];
      }
      return [];
    }),
  );
  const others = rows.flatMap((row) =>
    [...row.plain.text.matchAll(SEVERAL_LENGTHS)]
      .filter(([lengths]) => HAS_UNIT.test(lengths))
      .map((match) => words(flowOf(row, 0), match.index, match.index + match[0].length, true)),
  );
  return distinct([...captioned, ...others]);
}

/** The best before date or period, with its caption, because the rule is about these exact words. */
export function findBestBefore(rows: Row[]): Words[] {
  const all = rows.flatMap((row) =>
    [...row.plain.text.matchAll(BEST_BEFORE)].flatMap((caption) => {
      const lead = caption[0].length;
      const ends = flowsAfter(row, caption.index, rows).flatMap((flow) => {
        const when = WHEN.exec(flow.text.slice(lead));
        return when ? [{ flow, end: lead + when[0].length }] : [];
      });
      // "36 months from" goes on with "manufacture" on the next line.
      const [best] = ends.sort((a, b) => b.end - a.end);
      return best ? [words(best.flow, 0, best.end, false)] : [];
    }),
  );
  return distinct(all);
}

function distinct(all: Words[]): Words[] {
  const texts = all.map(({ value }) => value.text.toLowerCase());
  return all.filter((_, i) => texts.indexOf(texts[i] as string) === i);
}
