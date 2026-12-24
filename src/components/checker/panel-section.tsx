'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { planPanel, type DateKind } from '../../core/fix';
import type { LabelFacts } from '../../core/rules';
import type { Panel } from '../../pdf/panel';
import { ArtworkView } from './artwork-view';
import styles from './checker.module.css';
import { Choices, TextField } from './form-parts';
import { FIELD_LABELS } from './wording';

const DATE_KINDS = [
  ['made', 'Manufacture'],
  ['packed', 'Packing'],
  ['imported', 'Import'],
] as const;

/** Narrower than this, long words set the width anyway. Wider is a poster, not a label. */
const WIDTH_LIMITS = [30, 1000] as const;

type State = { is: 'ready' | 'working' | 'not-loaded' | 'rejected' } | { is: 'done'; panel: Panel };

/** Offers a panel with every fixable mistake fixed, once the user has supplied the missing facts. */
export function PanelSection({
  facts,
  packedOn,
  suggestedWidthMm,
  onEdit,
}: {
  facts: LabelFacts;
  packedOn: string;
  suggestedWidthMm: number;
  onEdit: () => void;
}) {
  const [date, setDate] = useState<DateKind>(facts.product.imported ? 'imported' : 'made');
  const [width, setWidth] = useState(String(Math.round(suggestedWidthMm)));
  const [problem, setProblem] = useState<string>();
  const [state, setState] = useState<State>({ is: 'ready' });
  const plan = useMemo(() => planPanel(facts, packedOn, date), [facts, packedOn, date]);
  const request = useRef(0);

  // An answer that arrives after the settings changed must not be shown.
  useEffect(
    () => () => {
      request.current++;
    },
    [],
  );
  const change = (apply: () => void) => {
    request.current++;
    apply();
    setProblem(undefined);
    setState({ is: 'ready' });
  };

  const make = async () => {
    const widthMm = Number(width);
    const [least, most] = WIDTH_LIMITS;
    if (!(widthMm >= least && widthMm <= most)) {
      setProblem(`Enter a width from ${least} to ${most} mm.`);
      return;
    }
    const own = ++request.current;
    setState({ is: 'working' });
    try {
      const [{ makePanel }, font] = await Promise.all([
        import('../../pdf/panel'),
        fetch('/panel-font.woff').then(async (response) => {
          if (!response.ok) throw new Error('The panel font did not load');
          return new Uint8Array(await response.arrayBuffer());
        }),
      ]);
      const panel = await makePanel(plan, packedOn, widthMm, font);
      if (own === request.current) setState({ is: 'done', panel });
    } catch (error) {
      console.error(error);
      const isRejected = error instanceof Error && error.name === 'PanelError';
      if (own === request.current) setState({ is: isRejected ? 'rejected' : 'not-loaded' });
    }
  };

  return (
    <section className="stack section no-print" aria-labelledby="corrected-panel">
      <h2 id="corrected-panel">Get a corrected panel</h2>
      {plan.needs.length > 0 ? (
        <>
          <p>
            We can fix sizes, spacing, units and the unit price. These need your answer first,
            because only you know them.
          </p>
          <ul className={styles.needs}>
            {plan.needs.map(({ field, message }) => (
              <li key={field ?? message}>
                {field && <strong>{FIELD_LABELS[field]}</strong>} {message}
              </li>
            ))}
          </ul>
          <button type="button" className="button" onClick={onEdit}>
            Add the missing details
          </button>
        </>
      ) : (
        <>
          <p>
            A block of text with every required detail, in letters large enough for this pack. Place
            it on your artwork at 100% size, on a plain light background.
          </p>
          <Choices
            legend="What the date on the pack shows"
            value={date}
            options={DATE_KINDS}
            onChange={(value) => change(() => setDate(value as DateKind))}
          />
          <TextField
            label="Panel width in mm"
            numeric
            value={width}
            problem={problem}
            hint="It may come out wider if a word needs more room."
            onChange={(value) => change(() => setWidth(value))}
          />
          {state.is !== 'done' && (
            <button
              type="button"
              className="button primary"
              disabled={state.is === 'working'}
              onClick={() => void make()}
            >
              {state.is === 'working' ? 'Making the panel' : 'Make the panel'}
            </button>
          )}
          <div role="status" className="stack">
            {state.is === 'not-loaded' && (
              <p className="problem">
                The panel maker did not load. Check your internet connection and try again.
              </p>
            )}
            {state.is === 'rejected' && (
              <p className="problem">
                The panel could not be made to pass our own check, so it is not offered. Check the
                details for unusual characters and try again.
              </p>
            )}
            {state.is === 'done' && <Finished panel={state.panel} />}
          </div>
        </>
      )}
    </section>
  );
}

function Finished({ panel }: { panel: Panel }) {
  const { pdf, svg, reading, widthMm, heightMm } = panel;
  const files = useMemo(
    () => ({
      pdf: new Blob([pdf.slice()], { type: 'application/pdf' }),
      svg: new Blob([svg], { type: 'image/svg+xml' }),
    }),
    [pdf, svg],
  );
  const size = [widthMm, heightMm].map((mm) => Math.round(mm)).join(' × ');
  return (
    <>
      <p>
        <strong>Checked.</strong> We opened the finished {size} mm panel and measured it again.
        Nothing failed.
      </p>
      <ArtworkView
        page={reading}
        pageNumber={1}
        pageCount={1}
        name="The corrected panel"
        highlights={[]}
        active={undefined}
      />
      <div className="actions">
        <button
          type="button"
          className="button primary"
          onClick={() => save(files.pdf, 'label-panel.pdf')}
        >
          Download PDF
        </button>
        <button type="button" className="button" onClick={() => save(files.svg, 'label-panel.svg')}>
          Download SVG
        </button>
      </div>
      <p className="hint">
        The letters in the SVG are shapes, so it needs no font. The font is Lato, which is free to
        print with.
      </p>
    </>
  );
}

function save(file: Blob, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  // The browser needs the address for a moment after the click.
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
