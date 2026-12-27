export type Tone = 'fail' | 'review' | 'pass' | 'soft';

/** A piece of a report. Word and PDF files are made from the same pieces. */
export type Block<Photo = Uint8Array> =
  | { is: 'title' | 'heading' | 'text' | 'note'; text: string }
  | { is: 'table'; head?: string[]; widths: number[]; rows: (string | Cell)[][] }
  | { is: 'photo'; data: Photo; description: string };

export interface Cell {
  text: string;
  tone?: Tone;
  /** A smaller line below. */
  note?: string | undefined;
}

export const TONE_COLOURS: Record<Tone, string> = {
  fail: 'C80067',
  review: '6B5D00',
  pass: '08703F',
  soft: '43566A',
};

export const FOOTER = 'Made with LabelGauge. A checking aid, not legal advice.';
