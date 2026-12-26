import type { TextBox } from './boxes';
import type { ReadLine, ReadWord } from './lines';

/** Which answer of the text model stands for which letter. */
export type Letters = [answer: number, letter: string][];

export interface ReadLetter {
  letter: string;
  /** From 0 to 1. */
  chance: number;
  /** Where the letter is in the line, from 0 at its left end to 1 at its right end. */
  at: number;
}

/**
 * Turns the answers of the text model into letters. The model looks at a line in many narrow steps,
 * and gives each step a chance for every letter, or for nothing (answer 0). It knows 18,000 signs, so
 * only those that can be on an English label take part.
 */
export function lettersIn(answers: ArrayLike<number>, steps: number, letters: Letters) {
  const size = answers.length / steps;
  const found: ReadLetter[] = [];
  let last = 0;
  for (let step = 0; step < steps; step++) {
    let [best, letter, chance] = [0, '', answers[step * size] as number];
    for (const [answer, sign] of letters) {
      const own = answers[step * size + answer] as number;
      if (own > chance) [best, letter, chance] = [answer, sign, own];
    }
    // A wide letter fills several steps. Two of the same letter have nothing between them.
    if (best !== 0 && best !== last) found.push({ letter, chance, at: (step + 0.5) / steps });
    last = best;
  }
  return found;
}

/** How sure the model is of a whole line, from 0 to 1. */
export const averageChance = (letters: ReadLetter[]) =>
  letters.reduce((total, { chance }) => total + chance, 0) / (letters.length || 1);

/** The box of a line includes some room above and below. This share of it is the letters. */
const LETTER_SHARE = 0.62;

/** Puts the letters of a line together to words, each with its place in the photo. */
export function toReadLine(letters: ReadLetter[], box: TextBox): ReadLine {
  const groups: ReadLetter[][] = [];
  let isNew = true;
  for (const item of letters) {
    if (item.letter === ' ') isNew = true;
    else {
      if (isNew) groups.push([]);
      groups.at(-1)?.push(item);
      isNew = false;
    }
  }
  const tall = box.height * LETTER_SHARE;
  const half = 0.5 / Math.max(8, letters.length);
  const words = groups.map((group, i): ReadWord => {
    const [first, last] = [group[0] as ReadLetter, group.at(-1) as ReadLetter];
    const [start, end] = [placeIn(box, first.at - half), placeIn(box, last.at + half)];
    const foot = (start[1] + end[1]) / 2 + tall / 2;
    return {
      text: group.map(({ letter }) => letter).join(''),
      confidence: 100 * Math.min(...group.map(({ chance }) => chance)),
      bbox: { x0: start[0], y0: foot - tall, x1: end[0], y1: foot },
      isAfterSpace: i > 0,
    };
  });
  const [start, end] = [placeIn(box, 0), placeIn(box, 1)];
  return {
    words,
    baseline: { x0: start[0], y0: start[1] + tall / 2, x1: end[0], y1: end[1] + tall / 2 },
  };
}

/** The middle of the line at a point between its left end (0) and its right end (1). */
function placeIn({ x, y, width, angle, bend }: TextBox, at: number): [number, number] {
  const u = (at - 0.5) * width;
  const v = bend * u * u;
  return [
    x + u * Math.cos(angle) - v * Math.sin(angle),
    y + u * Math.sin(angle) + v * Math.cos(angle),
  ];
}
