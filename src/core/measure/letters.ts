import type { Letters, LetterSize, UnmeasurableReason } from '../rules/types';

export interface MeasuredGlyph {
  /** The letter or letters this shape stands for. Empty when the PDF does not say. */
  text: string;
  size?: LetterSize;
  /** Why there is no size. */
  reason?: UnmeasurableReason;
}

type Group = 'digits' | 'capitals' | 'lowercase' | 'otherScripts';

/** Rule 7(3) exempts 1, i, I and l. j is an i with a tail, and १ is the Hindi 1. */
const NATURALLY_NARROW = /^[1iIlj१]$/u;
/** The rule does not exempt J, but many good fonts draw it narrow, so it is never a sure failure. */
const OFTEN_NARROW = 'J';
const VIRAMA = '\u094d';
const REPH = 'र\u094d';

/**
 * Which size rule a shape falls under, or `undefined` if its height does not count: punctuation,
 * vowel signs, and letters whose height includes an accent or vowel sign.
 *
 * Hindi digits are kept with Hindi letters. Their heights differ by design (० is about half of ५),
 * so they cannot be judged like 0-9.
 */
function groupOf(text: string): Group | undefined {
  if (/^[0-9]+$/.test(text)) return 'digits';
  const plain = text.normalize('NFD');
  if (plain === REPH || /^\p{M}/u.test(plain)) return undefined;

  // A half letter is written as the letter plus a virama, and keeps its full height.
  const letters = plain.replaceAll(VIRAMA, '');
  if (/^\p{Lu}+$/u.test(letters)) return 'capitals';
  if (/^\p{Ll}+$/u.test(letters)) return 'lowercase';
  if (/^[\p{Lo}\p{Nd}]+$/u.test(letters)) return 'otherScripts';
  return undefined;
}

function narrowest(sizes: LetterSize[]): LetterSize | undefined {
  const ratio = (size: LetterSize) => size.widthMm / size.heightMm;
  return sizes.reduce<LetterSize | undefined>(
    (best, size) => (!best || ratio(size) < ratio(best) ? size : best),
    undefined,
  );
}

/** Sums up the letter sizes in one piece of text, in the form the rules engine needs. */
export function lettersFrom(glyphs: MeasuredGlyph[]): Letters {
  const allText = glyphs.map((glyph) => glyph.text).join('');
  // Joined Hindi letters often have no name in the PDF. In English that is a warning sign.
  const mayHaveUnnamed = /\p{Script=Devanagari}/u.test(allText);

  const found: Record<Group, LetterSize[]> = {
    digits: [],
    capitals: [],
    lowercase: [],
    otherScripts: [],
  };
  const wide: Record<'main' | 'other', LetterSize[]> = { main: [], other: [] };

  for (const { text, size, reason } of glyphs) {
    if (text === '') {
      if (mayHaveUnnamed) continue;
      return { state: 'unmeasurable', reason: reason ?? 'unknown-letters' };
    }
    const group = groupOf(text);
    if (!group) continue;
    if (!size) return { state: 'unmeasurable', reason: reason ?? 'unknown-letters' };

    found[group].push(size);
    if (!NATURALLY_NARROW.test(text)) {
      const isMain = (group === 'digits' || group === 'capitals') && text !== OFTEN_NARROW;
      wide[isMain ? 'main' : 'other'].push(size);
    }
  }

  const shortest = (group: Group) => {
    const heights = found[group].map((size) => size.heightMm);
    return heights.length > 0 ? Math.min(...heights) : undefined;
  };
  const sizes = {
    digitsMm: shortest('digits'),
    capitalsMm: shortest('capitals'),
    lowercaseMm: shortest('lowercase'),
    otherScriptsMm: shortest('otherScripts'),
    narrowest: narrowest(wide.main),
    narrowestOther: narrowest(wide.other),
  };
  const known = Object.fromEntries(
    Object.entries(sizes).filter(([, value]) => value !== undefined),
  ) as { [Key in keyof typeof sizes]?: NonNullable<(typeof sizes)[Key]> };

  return Object.keys(known).length > 0
    ? { state: 'measured', ...known }
    : { state: 'unmeasurable', reason: 'no-letters' };
}
