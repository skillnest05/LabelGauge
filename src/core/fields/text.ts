/**
 * Label text in a form that is easy to search. `at[i]` is where character `i` came from.
 *
 * Hindi copied out of a PDF often loses vowel signs or gains spaces, so "अधिकतम" can arrive as
 * "अ धकतम". Hindi is therefore reduced to its main letters, for the captions and the label alike.
 */
export interface PlainText {
  text: string;
  at: number[];
  original: string;
}

const HINDI_LETTER = /[\u0904-\u0939\u0958-\u0961\uFFFD]/;
const DROPPED = /[\p{M}\u200b-\u200d\ufeffर]/u;
const RUPEES = /^(?:रुपये|रुपए|रुपया|रु|रू)(?![\u0900-\u0963])/;

export function toPlain(original: string): PlainText {
  let text = '';
  const at: number[] = [];
  const add = (value: string, index: number) => {
    for (const letter of value) {
      text += letter;
      at.push(index);
    }
  };

  for (let i = 0; i < original.length; i++) {
    const letter = original[i] as string;
    const rupees = letter === 'र' && RUPEES.exec(original.slice(i))?.[0];
    if (rupees && !HINDI_LETTER.test(original[i - 1] ?? '')) {
      add('rs', i);
      i += rupees.length - 1;
    } else if (/\s/.test(letter)) {
      const next = original.slice(i).trimStart()[0] ?? '';
      const isInsideHindi = HINDI_LETTER.test(text.at(-1) ?? '') && HINDI_LETTER.test(next);
      if (!isInsideHindi || RUPEES.test(original.slice(i).trimStart())) add(' ', i);
    } else if (!DROPPED.test(letter)) {
      add(simplify(letter), i);
    }
  }
  return { text, at, original };
}

function simplify(letter: string): string {
  if (/[०-९]/.test(letter)) return String(letter.charCodeAt(0) - 0x0966);
  if (/[’‘]/.test(letter)) return "'";
  if (/[‐-―−]/.test(letter)) return '-';
  return letter === '×' ? 'x' : letter;
}

/** The part of the original text that a stretch of plain text came from. */
export function originalRange(plain: PlainText, start: number, end: number): [number, number] {
  const { at, original } = plain;
  if (end <= start) return [0, 0];
  let from = at[start] as number;
  let to = (at[end - 1] as number) + 1;
  while (from > 0 && DROPPED.test(original[from - 1] as string)) from--;
  // A vowel sign here belongs to the letter before it, which is not part of this stretch.
  while (from > 0 && /\p{M}/u.test(original[from] as string)) from++;
  while (to < original.length && DROPPED.test(original[to] as string)) to++;
  return [from, to];
}

/** What the text reader shows for a letter the PDF does not name. */
export const UNREADABLE = '\uFFFD';

/**
 * Turns Hindi words into a search pattern that matches plain text. Joined letters, such as the ग्र in
 * ग्राम, are often unreadable, and an unreadable vowel sign can sit between any two letters.
 */
export function hindi(...words: string[]): string {
  return words
    .map((word) =>
      [...word.matchAll(/[\u0904-\u0939](?:\u094d[\u0904-\u0939])*|\./g)]
        .map(([cluster]) => {
          const { text } = toPlain(cluster);
          if (cluster === '.') return '\\.?';
          return cluster.length > 1 ? `(?:${text}|${UNREADABLE})` : text;
        })
        .filter((part) => part !== '')
        .map((part) => `${part}${UNREADABLE}*`)
        .join(''),
    )
    .join('|');
}
