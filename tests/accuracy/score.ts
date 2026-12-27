import {
  answersFrom,
  emptyPack,
  factsFrom,
  isHandTyped,
  fieldsToAsk,
  type PackAnswers,
} from '../../src/checker/draft';
import { checkLabel, type RuleId } from '../../src/core/rules';
import { openArtwork } from '../../src/pdf/artwork';
import { openPages, readPages } from '../../src/pdf/read-label';
import type { Score } from '../../src/site/accuracy';
import { PACKED_ON } from '../rules/helpers';
import answers from './labels.json';

const files = import.meta.glob<string>('./*.pdf', {
  query: '?url',
  import: 'default',
  eager: true,
});

export interface Label {
  id: string;
  size: number[];
  pack: Partial<PackAnswers>;
  planted: string[];
  alsoFair: string[];
  absent: string[];
  file: number;
  page: number;
}

/**
 * Checks every label from its PDF, as a person would who answers the questions about the pack but
 * never corrects a detail that was read wrongly. A printed detail that was not found stays
 * unconfirmed. A detail that is really not on the pack is reported as missing.
 */
export async function scoreLabels() {
  const labels = answers as Label[];
  const totals = { labels: labels.length, correct: 0, planted: 0 };
  const score: Score = {
    failed: 0,
    review: 0,
    missed: 0,
    wrongFails: 0,
    correctLabelsFailed: 0,
  };
  let correctLabelsWithReview = 0;
  const byRule: Record<string, { failed: number; review: number }> = {};
  /** What to look into when a number changes. */
  const notes: string[] = [];

  for (const file of new Set(labels.map((label) => label.file))) {
    const bytes = await (await fetch(files[`./labels-${file}.pdf`] ?? '')).arrayBuffer();
    const pages = await openPages(await openArtwork(new Uint8Array(bytes)));
    for (const label of labels.filter((item) => item.file === file)) {
      const page = pages[label.page - 1];
      if (!page) throw new Error(`${label.id} has no page`);
      const { suggestions, otherText } = await readPages([page]);
      const [width, height] = label.size;
      const pack: PackAnswers = {
        ...emptyPack(PACKED_ON),
        // None of these products is sold by its size or can go off.
        sizeMatters: false,
        goesOff: false,
        widthMm: String(width),
        heightMm: String(height),
        ...label.pack,
      };
      const details = answersFrom(suggestions);
      for (const name of fieldsToAsk(pack)) {
        const wasFound = !isHandTyped(name) && suggestions[name].length > 0;
        if (wasFound) details[name].answer = 'present';
        else if (label.absent.includes(name)) details[name].answer = 'missing';
      }
      const { facts, problems } = factsFrom(pack, details, otherText);
      if (!facts) throw new Error(`${label.id}: ${JSON.stringify(problems)}`);
      const result = checkLabel(facts, pack.packedOn);
      if (result.status !== 'checked') throw new Error(`${label.id} was not checked`);

      const rulesWith = (verdict: string) =>
        new Set<RuleId>(result.findings.filter((f) => f.verdict === verdict).map((f) => f.ruleId));
      const [fails, reviews] = [rulesWith('fail'), rulesWith('review')];
      if (label.planted.length === 0) {
        totals.correct++;
        if (fails.size > 0) score.correctLabelsFailed++;
        if (reviews.size > 0) correctLabelsWithReview++;
      }
      totals.planted += label.planted.length;
      for (const rule of label.planted as RuleId[]) {
        const counts = (byRule[rule] ??= { failed: 0, review: 0 });
        const outcome = fails.has(rule) ? 'failed' : reviews.has(rule) ? 'review' : 'missed';
        score[outcome]++;
        if (outcome === 'missed') notes.push(`${label.id}: missed ${rule}`);
        else counts[outcome]++;
      }
      const expected = [...label.planted, ...label.alsoFair];
      for (const { ruleId, verdict, message } of result.findings) {
        if (verdict !== 'fail' || expected.includes(ruleId)) continue;
        score.wrongFails++;
        notes.push(`${label.id}: wrong ${ruleId}, ${message}`);
      }
    }
  }
  return { totals, score, correctLabelsWithReview, byRule, notes };
}
