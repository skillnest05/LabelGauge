'use client';

import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { RULES, type CheckResult, type Finding, type Verdict } from '../../core/rules';
import type { ArtworkPage, Box } from '../../pdf/artwork';
import { PageDrawing, PhotoStrip, type Highlight } from './artwork-view';
import styles from './checker.module.css';
import { FIELD_LABELS, VERDICT_WORDS } from './wording';

const GROUPS = [
  ['fail', 'Fix these before printing'],
  ['review', 'Check these yourself'],
  ['pass', 'Passed'],
  ['not-applicable', 'Does not apply to this pack'],
] as const;

/** These rules look at several details, so the title says which one. */
const PER_DETAIL = new Set(['LG-12', 'LG-13', 'LG-15']);

function titleOf({ ruleId, field }: Finding): string {
  const title = RULES.find((rule) => rule.id === ruleId)?.title ?? ruleId;
  if (!field || !PER_DETAIL.has(ruleId)) return title;
  return `${title.split(' of ')[0]}: ${FIELD_LABELS[field].toLowerCase().replace('mrp', 'MRP')}`;
}

function headline(result: CheckResult, isPrinted: boolean): string {
  if (result.status === 'exempt') return 'This pack is exempt';
  if (result.status === 'unsupported') return 'LabelGauge does not cover this pack';
  const count = (verdict: Verdict) =>
    result.findings.filter((finding) => finding.verdict === verdict).length;
  const things = (number: number) => `${number} ${number === 1 ? 'problem' : 'problems'}`;
  if (result.verdict === 'fail') {
    return `${things(count('fail'))} ${isPrinted ? 'on this pack' : 'to fix before you print'}`;
  }
  if (result.verdict === 'review') {
    const number = count('review');
    return `No failures found, but ${number === 1 ? '1 thing needs' : `${number} things need`} your review`;
  }
  return 'Every check passed';
}

/** The failed checks in the order they are numbered, in the list and on the artwork. */
export const failedChecks = (findings: readonly Finding[]) =>
  findings.filter((finding) => finding.verdict === 'fail');

function counts(findings: readonly Finding[]): string {
  const count = (verdict: Verdict) =>
    findings.filter((finding) => finding.verdict === verdict).length;
  const [passed, review] = [count('pass'), count('review')];
  const done = `${passed} ${passed === 1 ? 'check' : 'checks'} passed.`;
  if (review === 0) return done;
  return `${done} ${review} ${review === 1 ? 'needs' : 'need'} your own check.`;
}

/** The result of a check. With `pages`, each finding can also be shown on the artwork. */
export function Report({
  result,
  children,
  actions,
  requiredMm = 0,
  pages = [],
  active,
  onShow,
}: {
  result: CheckResult;
  /** One line under the headline, such as what was checked. */
  children: ReactNode;
  /** What to do next, shown after the problems. */
  actions?: ReactNode;
  requiredMm?: number;
  pages?: ArtworkPage[];
  active?: Highlight | undefined;
  onShow?: (highlight: Highlight | undefined) => void;
}) {
  const findings = result.status === 'checked' ? result.findings : [];
  // A photo is of a pack that is already printed.
  const isPrinted = pages[0]?.isPhoto === true;

  // A printed report shows every check, so the closed groups are opened while it prints.
  useEffect(() => {
    let opened: HTMLDetailsElement[] = [];
    const open = () => {
      opened = [
        ...document.querySelectorAll<HTMLDetailsElement>('details[data-print-open]:not([open])'),
      ];
      for (const group of opened) group.open = true;
    };
    const close = () => {
      for (const group of opened) group.open = false;
    };
    window.addEventListener('beforeprint', open);
    window.addEventListener('afterprint', close);
    return () => {
      window.removeEventListener('beforeprint', open);
      window.removeEventListener('afterprint', close);
    };
  }, []);
  return (
    <>
      <div className={styles.summary}>
        <h1 tabIndex={-1}>{headline(result, isPrinted)}</h1>
        {findings.length > 0 && <p>{counts(findings)}</p>}
        <p className="hint">{children}</p>
      </div>
      {result.status !== 'checked' && (
        <p>
          {result.reason}
          {result.status === 'exempt' && ` (${result.clause})`}
        </p>
      )}
      {GROUPS.map(([verdict, title]) => {
        const items = findings.filter((finding) => finding.verdict === verdict);
        if (items.length === 0)
          return verdict === 'fail' ? <Fragment key={verdict}>{actions}</Fragment> : null;
        const list = (
          <ul className={styles.findings}>
            {items.map((finding, i) => (
              <FindingItem
                key={`${finding.ruleId}-${i}`}
                finding={finding}
                number={verdict === 'fail' ? i + 1 : undefined}
                requiredMm={requiredMm}
                pages={pages}
                active={active}
                onShow={onShow}
              />
            ))}
          </ul>
        );
        return verdict === 'fail' || verdict === 'review' ? (
          <section key={verdict} className="stack" aria-labelledby={`group-${verdict}`}>
            <h2 id={`group-${verdict}`}>
              {verdict === 'fail' && isPrinted ? 'Problems on this pack' : title}
            </h2>
            {list}
            {verdict === 'fail' && actions}
          </section>
        ) : (
          <details key={verdict} className={`glass ${styles.quietGroup}`} data-print-open>
            <summary>
              {title} ({items.length})
            </summary>
            {list}
          </details>
        );
      })}
    </>
  );
}

function FindingItem({
  finding,
  number,
  requiredMm,
  pages,
  active,
  onShow,
}: {
  finding: Finding;
  number: number | undefined;
  requiredMm: number;
  pages: ArtworkPage[];
  active: Highlight | undefined;
  onShow: ((highlight: Highlight | undefined) => void) | undefined;
}) {
  const { verdict, message, expected, actual, evidence, field, clause } = finding;
  const tone = verdict === 'not-applicable' ? 'neutral' : verdict;
  const [isOpen, setIsOpen] = useState(false);
  const page = evidence && pages[evidence.page - 1];
  const isActive = isOpen && active !== undefined && active.box === evidence?.box;
  return (
    <li className={styles.finding} data-tone={tone}>
      {number === undefined ? (
        <VerdictIcon verdict={verdict} />
      ) : (
        <span className={styles.number} aria-hidden="true">
          {number}
        </span>
      )}
      <div>
        <h3>
          {titleOf(finding)}
          <span className="visually-hidden">: {VERDICT_WORDS[verdict]}</span>
        </h3>
        <p>
          {message} <span className="hint">{clause}</span>
        </p>
      </div>
      {(expected || actual) && (
        <dl className={styles.compare}>
          {actual && (
            <div>
              <dt className="visually-hidden">On the label</dt>
              <dd>{actual}</dd>
            </div>
          )}
          {expected && (
            <div>
              <dt>Needs </dt>
              <dd>{expected}</dd>
            </div>
          )}
        </dl>
      )}
      {evidence && page && onShow && (
        <button
          type="button"
          className={`button small no-print ${styles.look}`}
          aria-expanded={isActive}
          onClick={() => {
            setIsOpen(!isActive);
            onShow(
              isActive
                ? undefined
                : { ...evidence, tone, label: field ? FIELD_LABELS[field] : titleOf(finding) },
            );
          }}
        >
          {isActive ? 'Close' : 'Look closer'}
        </button>
      )}
      {isActive && evidence && page?.isPhoto && (
        <PhotoStrip page={page} box={evidence.box} name={titleOf(finding)} />
      )}
      {isActive && evidence && page && !page.isPhoto && (
        <Loupe page={page} box={evidence.box} {...(finding.ruleId === 'LG-12' && { requiredMm })} />
      )}
    </li>
  );
}

/** The detail enlarged, with a millimetre scale and a bar of the height the rule asks for. */
function Loupe({
  page,
  box: [x, y, w, h],
  requiredMm,
}: {
  page: ArtworkPage;
  box: Box;
  requiredMm?: number;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => setWidth(frame.current?.clientWidth ?? 0), []);

  // Shows the start of the detail large enough to compare heights by eye.
  const shownMm = Math.min(Math.max(w + 2, 12), 45);
  const heightMm = Math.min(Math.max(h, requiredMm ?? 0) + 3, 22);
  const area: Box = [Math.max(0, x - 1), Math.max(0, y - 1.5), shownMm, heightMm];
  return (
    <figure className={styles.loupe}>
      <div>
        <div ref={frame} style={{ aspectRatio: `${shownMm} / ${heightMm}` }}>
          <PageDrawing page={page} area={area} width={width} label="The detail, enlarged" />
        </div>
        {requiredMm !== undefined && (
          <div className={styles.loupeSide}>
            <span
              className={styles.needed}
              style={{
                height: `${(requiredMm / heightMm) * 100}%`,
                top: `${((y - area[1]) / heightMm) * 100}%`,
              }}
            >
              {requiredMm} mm
            </span>
          </div>
        )}
      </div>
      <svg className={styles.loupeRuler} aria-hidden="true">
        {Array.from({ length: Math.floor(shownMm) + 1 }, (_, mm) => (
          <line
            key={mm}
            x1={`${(mm / shownMm) * 100}%`}
            x2={`${(mm / shownMm) * 100}%`}
            y1={0}
            y2={mm % 10 === 0 ? 14 : mm % 5 === 0 ? 10 : 6}
          />
        ))}
      </svg>
      <figcaption>
        {requiredMm === undefined
          ? 'Each mark is 1 mm.'
          : `Each mark is 1 mm. The bar is ${requiredMm} mm, the height the rule asks for.`}
      </figcaption>
    </figure>
  );
}

export function VerdictIcon({ verdict }: { verdict: Verdict }) {
  const paths: Record<Verdict, string> = {
    pass: 'M7.5 13.5l4 4 7-8.5',
    fail: 'M8.5 8.5l9 9M17.5 8.5l-9 9',
    review: 'M13 6.5v8M13 17.5v2.5',
    'not-applicable': 'M8 13h10',
  };
  return (
    <svg className={styles.icon} data-tone={verdict} viewBox="0 0 26 26" aria-hidden="true">
      <circle cx="13" cy="13" r="13" />
      <path d={paths[verdict]} />
    </svg>
  );
}
