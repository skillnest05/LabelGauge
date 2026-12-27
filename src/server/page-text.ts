import { findCaptions } from '../core/fields/captions';
import { listingLines, MAX_LISTING_TEXT } from '../listing/lines';

/** Their content is not text for readers. It is skipped up to the closing tag. */
const RAW = new Set('script style noscript template iframe object textarea title'.split(' '));
/** Menus and footers name the shop, not the maker of the product. */
const SKIPPED = new Set('nav footer svg select'.split(' '));
const BLOCKS = new Set(
  'address article aside blockquote body br button caption details div dl dt fieldset figcaption figure form h1 h2 h3 h4 h5 h6 header hr li main ol option p pre section summary table tbody tfoot thead ul'.split(
    ' ',
  ),
);
const ENDS_ROW = new Set(['tr', 'dd', 'table', 'dl']);
const ENDS_CELL = new Set(['td', 'th', 'dt']);

const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
  bull: '•',
  middot: '·',
  times: '×',
  deg: '°',
  copy: '©',
  reg: '®',
  trade: '™',
  lrm: '',
  rlm: '',
  shy: '',
  zwnj: '',
};
const decode = (text: string) =>
  text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w{2,8}));/gi, (all, decimal, hex, name) => {
    if (name) return NAMED[name] ?? all;
    const code = decimal ? Number(decimal) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
  });

/** Where a tag ends. A ">" inside a quoted value does not end it. */
function endOfTag(html: string, start: number): number {
  let quote = '';
  for (let i = start; i < html.length; i++) {
    const letter = html[i] ?? '';
    if (quote) {
      if (letter === quote) quote = '';
    } else if (letter === '"' || letter === "'") quote = letter;
    else if (letter === '>') return i + 1;
  }
  return html.length;
}

/**
 * The text of a web page as people see it: a line for each block, and a tab between two cells.
 * It goes through the page once, so a page made to be slow cannot keep the server busy.
 */
export function textOfHtml(html: string): string {
  let text = '';
  // The strongest break since the last text. A cell that ends weighs more than a block inside it.
  let gap = 0;
  const GAPS = ['', ' ', '\n', '\t', '\n'];
  const leave = (size: number) => (gap = Math.max(gap, size));
  const write = (part: string) => {
    const words = decode(part).replace(/\s+/g, ' ');
    if (words.startsWith(' ')) leave(1);
    if (words.trim() === '') return;
    text += (text && GAPS[gap]) + words.trim();
    gap = words.endsWith(' ') ? 1 : 0;
  };
  let skipping: { name: string; depth: number } | undefined;

  for (let i = 0; i < html.length;) {
    const tag = html.indexOf('<', i);
    if (!skipping) write(html.slice(i, tag < 0 ? undefined : tag));
    if (tag < 0) break;
    if (html.startsWith('<!--', tag)) {
      const end = html.indexOf('-->', tag + 4);
      i = end < 0 ? html.length : end + 3;
      continue;
    }
    const found = /^<(\/?)([a-z][a-z0-9]*)/i.exec(html.slice(tag, tag + 20));
    if (!found) {
      const isMarkup = /[!?/]/.test(html[tag + 1] ?? '');
      if (!isMarkup && !skipping) write('<');
      i = isMarkup ? endOfTag(html, tag) : tag + 1;
      continue;
    }
    i = endOfTag(html, tag);
    const isEnd = found[1] === '/';
    const name = (found[2] ?? '').toLowerCase();
    if (!isEnd && RAW.has(name)) {
      const close = new RegExp(`</${name}`, 'gi');
      close.lastIndex = i;
      const end = close.exec(html);
      i = end ? endOfTag(html, end.index) : html.length;
    } else if (skipping) {
      if (name === skipping.name) skipping.depth += isEnd ? -1 : 1;
      if (skipping.depth === 0) skipping = undefined;
    } else if (!isEnd && SKIPPED.has(name)) {
      if (html[i - 2] !== '/') skipping = { name, depth: 1 };
      leave(2);
    } else if (isEnd && ENDS_ROW.has(name)) leave(4);
    else if (isEnd && ENDS_CELL.has(name)) leave(3);
    else if (BLOCKS.has(name) || name === 'tr') leave(2);
  }
  return text;
}

type Json = Record<string, unknown>;
const asText = (value: unknown) => (typeof value === 'string' ? value : '');

/** Products that the page describes for search engines. */
function productsIn(html: string): Json[] {
  const found: Json[] = [];
  const visit = (value: unknown, depth = 0): void => {
    if (typeof value !== 'object' || value === null || depth > 6) return;
    if (Array.isArray(value)) return value.slice(0, 50).forEach((item) => visit(item, depth + 1));
    const node = value as Json;
    if ([node['@type']].flat().includes('Product')) found.push(node);
    else visit(node['@graph'] ?? node.mainEntity, depth + 1);
  };
  const start = /<script[^<>]{0,200}application\/ld\+json[^<>]{0,200}>/gi;
  for (let match = start.exec(html); match; match = start.exec(html)) {
    const end = html.indexOf('</script', start.lastIndex);
    if (end < 0) break;
    try {
      visit(JSON.parse(html.slice(start.lastIndex, end)));
    } catch {
      // Broken data of the shop. The page itself is still read.
    }
    start.lastIndex = end;
  }
  return found;
}

/**
 * The lines of a product page that matter for a label, or `undefined` when there are none. The
 * price for search engines is left out, because it is what the shop asks and not the MRP.
 */
export function listingText(html: string): string | undefined {
  // Menus and other products often come before the heading.
  const heading = html.search(/<h1[\s>]/i);
  const products = productsIn(html);
  return (
    (heading > 0 ? linesOf(html.slice(heading), products) : undefined) ?? linesOf(html, products)
  );
}

function linesOf(html: string, [product]: Json[]): string | undefined {
  const barcode = asText(product?.gtin13 ?? product?.gtin);
  const lines = [
    decode(asText(product?.name)),
    ...listingLines(textOfHtml(html), Infinity),
    ...listingLines(textOfHtml(asText(product?.description)), Infinity),
    /^\d{8,14}$/.test(barcode) ? `Barcode: ${barcode}` : '',
  ]
    .filter((line) => line !== '')
    .map((line) => line.slice(0, 2000));
  const captioned = lines.flatMap((line, i) =>
    findCaptions(line).some(({ kind }) => kind !== 'other') ? [i] : [],
  );
  if (captioned.length === 0) return undefined;

  const total = lines.reduce((sum, line) => sum + line.length + 1, 0);
  if (total <= MAX_LISTING_TEXT) return lines.join('\n');
  // Too long. Captions with the lines around them come first, then the page from its start.
  const near = captioned.flatMap((i) => [i, i + 1, i + 2, i - 1]);
  const order = [...new Set([0, ...near, ...lines.keys()])];
  const kept: number[] = [];
  let room = MAX_LISTING_TEXT;
  for (const i of order) {
    const line = lines[i];
    if (line === undefined || line.length + 1 > room) continue;
    kept.push(i);
    room -= line.length + 1;
  }
  return kept
    .sort((a, b) => a - b)
    .map((i) => lines[i])
    .join('\n');
}
