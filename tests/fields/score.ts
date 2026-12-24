import { findDetails, type LabelLine, type Suggestions } from '../../src/core/fields';
import { hindi, toPlain, UNREADABLE } from '../../src/core/fields/text';
import { openArtwork, type Artwork } from '../../src/pdf/artwork';
import labels from '../fixtures/packs/packs.json';

const urls = import.meta.glob('../fixtures/packs/*.pdf', {
  query: '?url',
  import: 'default',
  eager: true,
});
const opened = new Map<string, Promise<Artwork>>();

export type PackLabel = (typeof labels)[number];
export const labelsIn = (set: string) => labels.filter((label) => label.set === set);

export function open(file: string): Promise<Artwork> {
  const load = async () => {
    const response = await fetch(urls[`../fixtures/packs/${file}`] as string);
    return openArtwork(new Uint8Array(await response.arrayBuffer()));
  };
  const artwork = opened.get(file) ?? load();
  opened.set(file, artwork);
  return artwork;
}

export async function readLines(label: PackLabel): Promise<LabelLine[]> {
  const artwork = await open(label.file);
  const pages = await Promise.all(label.pages.map((page) => artwork.readPage(page)));
  return pages.flatMap((page, i) => page.lines.map((line) => ({ ...line, page: i + 1 })));
}

/** Ignores capitals, spaces and punctuation, which do not change what a detail says. */
const simplify = (value: unknown): unknown =>
  typeof value === 'string'
    ? value.toLowerCase().replace(/[^\p{L}\p{M}\p{N}@]/gu, '')
    : value && typeof value === 'object'
      ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, simplify(item)]))
      : value;

/** Whether the text is right apart from Hindi letters that the PDF does not name. */
function isRightButUnreadable(expected: unknown, got: unknown): boolean {
  const all = (value: unknown) => Object.values((value ?? {}) as object).map(String);
  const [wanted, shown] = [all(expected), all(got)];
  if (!shown.some((text) => text.includes(UNREADABLE)) || wanted.length !== shown.length)
    return false;
  return wanted.every((text, i) => {
    const letters = toPlain(shown[i] as string).text.replace(/[^\u0904-\u0939\uFFFD]/g, '');
    const digits = (value: string) => toPlain(value).text.replace(/[^0-9a-z@]/gi, '');
    const pattern = new RegExp(`^${UNREADABLE}*(?:${hindi(text)})$`);
    return pattern.test(letters) && digits(text) === digits(shown[i] as string);
  });
}

export interface Miss {
  label: string;
  field: string;
  expected: unknown;
  got: unknown;
}

/** Compares the first suggestion for each detail with the answers. */
export async function score(set: string) {
  const misses: Miss[] = [];
  const falseFinds: Miss[] = [];
  let total = 0;
  let unreadable = 0;
  for (const label of labelsIn(set)) {
    const found = findDetails(await readLines(label));
    for (const field of Object.keys(found) as (keyof Suggestions)[]) {
      const expected = (label.facts as Partial<Record<string, object>>)[field];
      const first = found[field][0]?.value as Record<string, unknown> | undefined;
      // The exact quantity wording is checked in its own tests.
      const got = first && field === 'netQuantity' ? { ...first, text: undefined } : first;
      const same = (a: unknown, b: unknown) =>
        JSON.stringify(
          Object.entries((simplify(a) ?? {}) as object)
            .filter(([, v]) => v !== undefined)
            .sort(),
        ) ===
        JSON.stringify(
          Object.entries((simplify(b) ?? {}) as object)
            .filter(([, v]) => v !== undefined)
            .sort(),
        );
      if (expected) {
        total++;
        if (isRightButUnreadable(expected, got)) unreadable++;
        else if (!same(expected, got)) misses.push({ label: label.id, field, expected, got });
      } else if (got) {
        falseFinds.push({ label: label.id, field, expected, got });
      }
    }
  }
  return { total, right: total - misses.length - unreadable, unreadable, misses, falseFinds };
}
