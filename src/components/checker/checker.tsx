'use client';

import { startTransition, useEffect, useMemo, useRef, useState } from 'react';
import {
  answersFrom,
  emptyPack,
  factsFrom,
  fieldsToAsk,
  newScale,
  otherWords,
  placementOf,
  placementSeen,
  productFrom,
  remeasured,
  scaleFrom,
  scaleOfCard,
  withPackingDate,
  type Details,
  type PackAnswers,
  type Problems,
  type ScaleDraft,
} from '../../checker/draft';
import { checkLabel } from '../../core/rules';
import { failedChecks } from '../../reports/result-words';
import type { CheckResult, FieldName, LabelFacts } from '../../core/rules';
import type { LoadedLabel } from '../../pdf/load';
import type { Box } from '../../pdf/artwork';
import { beginWaiting } from '../waiting';
import { ArtworkView, ListingText, type Highlight } from './artwork-view';
import styles from './checker.module.css';
import { DetailsStep } from './details-step';
import { PackStep } from './pack-step';
import { ResultStep } from './result-step';
import { UploadStep } from './upload-step';
import { FIELD_LABELS } from './wording';

const STEPS = ['Label', 'Pack', 'Details', 'Result'] as const;

/** Today on this computer, as YYYY-MM-DD. */
function today(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function Checker() {
  const [step, setStep] = useState(0);
  const [label, setLabel] = useState<LoadedLabel>();
  const [fileName, setFileName] = useState('');
  const [answers, setAnswers] = useState<PackAnswers>(() => emptyPack(''));
  const [details, setDetails] = useState<Details>();
  const pack = useMemo(
    () => (details ? withPackingDate(answers, details) : answers),
    [answers, details],
  );
  const [problems, setProblems] = useState<Problems>({});
  const [outcome, setOutcome] = useState<{ facts: LabelFacts; result: CheckResult }>();
  const [pageNumber, setPageNumber] = useState(1);
  const [active, setActive] = useState<Highlight>();
  const [markedArea, setMarkedArea] = useState<Box>();
  const top = useRef<HTMLDivElement>(null);

  const [scales, setScales] = useState<(ScaleDraft | undefined)[]>([]);

  const close = label?.close;
  useEffect(() => () => close?.(), [close]);

  const shownStep = useRef(0);
  const endWaiting = useRef<() => void>(undefined);
  const goTo = (next: number) => {
    endWaiting.current?.();
    if (next !== step) endWaiting.current = beginWaiting();
    // The new step is built in small pieces, so the page answers at once on slow phones too.
    startTransition(() => {
      setStep(next);
      setActive(undefined);
      setMarkedArea(undefined);
    });
  };
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    endWaiting.current?.();
    top.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    // On a phone the artwork comes first and looks the same in each step, so it is scrolled past.
    top.current?.querySelector('[data-progress]')?.scrollIntoView({ block: 'start' });
  }, [step]);
  useEffect(() => () => endWaiting.current?.(), []);
  const show = (highlight: Highlight | undefined) => {
    setActive(highlight);
    if (highlight) setPageNumber(highlight.page);
  };

  const start = (loaded: LoadedLabel, name: string) => {
    const size = loaded.pages[0];
    const inMm = (value = 0) => String(Math.round(value * 10) / 10);
    const { source, reading } = loaded;
    const found = answersFrom(reading.suggestions, source === 'photo' ? today() : undefined);
    setLabel(loaded);
    setFileName(name);
    setAnswers({
      ...emptyPack(today()),
      ...productFrom(found, loaded.reading),
      source: loaded.source,
      // A photo shows one side, and reading it can go wrong. The user is asked about it.
      placement: loaded.source === 'photo' ? null : placementOf(loaded.reading),
      // The words that were found are in English, but there may be others.
      ...(loaded.source === 'photo' && {
        inEnglishOrHindi: placementSeen(loaded.reading) ? true : null,
      }),
      ...(loaded.source === 'artwork' && {
        widthMm: inMm(size?.widthMm),
        heightMm: inMm(size?.heightMm),
      }),
    });
    setScales(
      loaded.source === 'photo' ? loaded.pages.map((_, i) => scaleOfCard(loaded.cards?.[i])) : [],
    );
    setDetails(found);
    setProblems({});
    setOutcome(undefined);
    setPageNumber(1);
    goTo(1);
  };
  const startAgain = () => {
    setLabel(undefined);
    setDetails(undefined);
    goTo(0);
  };

  const changeScale = (next: ScaleDraft | undefined) =>
    setScales((old) => old.map((scale, i) => (i === pageNumber - 1 ? next : scale)));
  /** Measures the letters in the photos with the sizes that were marked. */
  const measure = () => {
    if (!label?.measureWith) return;
    const measured = label.measureWith(scales.map((scale) => scale && scaleFrom(scale)));
    setLabel(measured);
    setDetails((old) => old && remeasured(old, measured.reading.suggestions));
  };

  const check = () => {
    if (!details || !label) return;
    const { facts, problems: found } = factsFrom(pack, details, otherWords(label.reading, pack));
    setProblems(found);
    if (!facts) {
      requestAnimationFrame(() =>
        top.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    setOutcome({ facts, result: checkLabel(facts, pack.packedOn) });
    goTo(3);
  };

  const highlights = useMemo((): Highlight[] => {
    if (!details || step < 2) return [];
    const failed =
      step === 3 && outcome?.result.status === 'checked'
        ? failedChecks(outcome.result.findings)
        : [];
    const worst = (field: FieldName) => {
      if (step !== 3 || outcome?.result.status !== 'checked') return 'neutral';
      const verdicts = outcome.result.findings
        .filter((finding) => finding.field === field)
        .map((finding) => finding.verdict);
      if (verdicts.includes('fail')) return 'fail';
      return verdicts.includes('review') ? 'review' : 'pass';
    };
    return fieldsToAsk(pack).flatMap((field) => {
      const { mark, answer } = details[field];
      if (!mark || answer === 'missing') return [];
      const { page, box } = mark.evidence;
      const numbers = failed.flatMap((finding, i) => (finding.field === field ? [i + 1] : []));
      return [{ page, box, label: FIELD_LABELS[field], tone: worst(field), numbers } as const];
    });
  }, [details, outcome, pack, step]);

  const page = label?.pages[pageNumber - 1];
  const progress = (
    <nav aria-label="Progress" className={`no-print ${styles.progress}`} data-progress>
      <ol className={styles.steps}>
        {STEPS.map((name, index) => (
          <li key={name} aria-current={index === step ? 'step' : undefined}>
            {index < step ? (
              <button type="button" onClick={() => (index === 0 ? startAgain() : goTo(index))}>
                {name}
              </button>
            ) : (
              <span>{name}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
  return (
    <div className={`wrap ${styles.checker}`} ref={top}>
      {!label || !page || !details || step === 0 ? (
        <>
          {progress}
          <UploadStep onLoaded={start} />
        </>
      ) : (
        <div className={styles.split}>
          <div className={`glass ${styles.artwork}`}>
            {page.isText ? (
              <ListingText page={page} highlights={highlights} active={active} />
            ) : (
              <ArtworkView
                page={page}
                pageNumber={pageNumber}
                pageCount={label.pages.length}
                onPage={setPageNumber}
                highlights={highlights}
                active={active}
                {...(step < 3 && !page.isPhoto && { onMark: setMarkedArea, marked: markedArea })}
                scale={scales[pageNumber - 1]}
                {...(step === 1 && {
                  onScale: (points) => {
                    const scale = scales[pageNumber - 1];
                    if (scale) changeScale({ ...scale, points });
                  },
                })}
              />
            )}
          </div>
          <div>
            {progress}
            {step === 1 && (
              <PackStep
                pack={pack}
                onChange={(changes) => setAnswers((old) => ({ ...old, ...changes }))}
                page={page}
                pageNumber={pageNumber}
                marked={markedArea}
                scales={scales}
                seen={label.source === 'photo' ? placementSeen(label.reading) : undefined}
                onScaleKind={(kind) => changeScale(kind && newScale(kind, page, pack))}
                onScale={(changes) => {
                  const scale = scales[pageNumber - 1];
                  if (scale) changeScale({ ...scale, ...changes });
                }}
                onPage={setPageNumber}
                onDone={() => {
                  measure();
                  goTo(2);
                }}
              />
            )}
            {step === 2 && (
              <DetailsStep
                label={label}
                pack={pack}
                details={details}
                problems={problems}
                onChange={(field, changes) =>
                  setDetails((old) => old && { ...old, [field]: { ...old[field], ...changes } })
                }
                onShow={show}
                marked={markedArea && { page: pageNumber, box: markedArea }}
                onBack={() => goTo(1)}
                onCheck={check}
              />
            )}
            {step === 3 && outcome && (
              <ResultStep
                {...outcome}
                fileName={fileName}
                label={label}
                active={active}
                onShow={show}
                onEdit={() => goTo(2)}
                onStartAgain={startAgain}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
