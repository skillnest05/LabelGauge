import { answersFrom, isHandTyped, type Details } from '../../src/checker/draft';
import { openArtwork, type ArtworkPage } from '../../src/pdf/artwork';
import { openPages, readPages } from '../../src/pdf/read-label';
import { readPhotos } from '../../src/photo/read-photos';
import accuracyLabels from '../accuracy/labels.json';
import { labelsIn, open } from '../fields/score';
import { takePhoto, type Shot } from './take-photo';

const files = import.meta.glob<string>('../accuracy/*.pdf', {
  query: '?url',
  import: 'default',
  eager: true,
});

export interface Label {
  id: string;
  pages: () => Promise<ArtworkPage[]>;
}

/** The labels that the photo reader was adjusted on. */
export const practice: Label[] = accuracyLabels.map(({ id, file, page }) => ({
  id,
  async pages() {
    const bytes = await (await fetch(files[`../accuracy/labels-${file}.pdf`] ?? '')).arrayBuffer();
    const pages = await openPages(await openArtwork(new Uint8Array(bytes)));
    return pages.slice(page - 1, page);
  },
}));

/** Labels in other fonts and layouts, which the photo reader was not adjusted on. */
export const unseen: Label[] = labelsIn('unseen').map((label) => ({
  id: label.id,
  async pages() {
    const artwork = await open(label.file);
    return Promise.all(label.pages.map((page) => artwork.readPage(page)));
  },
}));

export interface Score {
  boxes: number;
  /** Boxes for sizes and best before dates, which are read since the published first run. */
  newer: number;
  /** The box holds what the PDF says. */
  right: number;
  /** The value is wrong, and the app asks the user about it. */
  asked: number;
  /** The box is empty. */
  empty: number;
  /** The one that matters: a wrong value that the app does not ask about. */
  wrong: number;
  /** Details filled in that the label does not have, without asking. */
  invented: number;
}

/** Capitals, spaces and full stops are quick to see and do not change a result. */
const plain = (text = '') => text.toLowerCase().replace(/[\s.,;:|-]+/g, '');

/** Compares each answer box filled in from photos with the same box filled in from the PDF. */
export async function scorePhotos(label: Label, shot: Shot) {
  const pages = await label.pages();
  const truth = answersFrom((await readPages(pages)).suggestions);
  const photos = await Promise.all(pages.map((page) => takePhoto(page, shot)));
  const { reading, close } = await readPhotos(photos);
  close();
  const seen = answersFrom(reading.suggestions);

  const score: Score = { boxes: 0, newer: 0, right: 0, asked: 0, empty: 0, wrong: 0, invented: 0 };
  const notes: string[] = [];
  for (const field of Object.keys(truth) as (keyof Details)[]) {
    if (isHandTyped(field)) continue;
    const [printed, read] = [truth[field], seen[field]];
    if (!printed.mark) {
      if (read.answer === 'present') {
        score.invented++;
        notes.push(`${label.id} ${field} invented: ${JSON.stringify(read.values)}`);
      }
      continue;
    }
    for (const [key, value] of Object.entries(printed.values)) {
      if (value === '' || (field === 'netQuantity' && key === 'text')) continue;
      const got = read.values[key] ?? '';
      const isRight = read.mark !== undefined && plain(got) === plain(value);
      score.boxes++;
      if (field === 'dimensions' || field === 'bestBefore') score.newer++;
      if (isRight) score.right++;
      else if (!read.mark || got === '') score.empty++;
      else if (read.answer === 'unknown') score.asked++;
      else score.wrong++;
      if (!isRight)
        notes.push(`${label.id} ${field}.${key} [${read.answer}]: "${got}" for "${value}"`);
    }
  }
  return { score, notes, lines: reading.lines.map(({ line }) => line.text) };
}

/** Scores several labels, each photographed in another way. */
export async function scoreAll(labels: Label[], shots: Shot[]) {
  const total: Score = { boxes: 0, newer: 0, right: 0, asked: 0, empty: 0, wrong: 0, invented: 0 };
  const queue = [...labels.entries()];
  const notes: string[] = [];
  const work = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [i, label] = next;
      const one = await scorePhotos(label, shots[i % shots.length] as Shot);
      for (const key of Object.keys(total) as (keyof Score)[]) total[key] += one.score[key];
      notes.push(...one.notes);
    }
  };
  // Each photo keeps one core busy, and its reader needs about half a gigabyte.
  const atOnce = Math.max(2, Math.floor(navigator.hardwareConcurrency / 3));
  await Promise.all(Array.from({ length: atOnce }, work));
  return { total, notes: notes.sort() };
}
