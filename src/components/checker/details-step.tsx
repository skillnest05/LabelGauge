'use client';

import { useId, useRef, useState } from 'react';
import {
  fieldsToAsk,
  isHandTyped,
  markFrom,
  valuesFrom,
  type Answer,
  type Detail,
  type Details,
  type PackAnswers,
  type Problems,
} from '../../checker/draft';
import type { FieldName, Letters } from '../../core/rules/types';
import type { Box } from '../../pdf/artwork';
import type { LoadedLabel } from '../../pdf/load';
import { PhotoStrip, type Highlight } from './artwork-view';
import styles from './checker.module.css';
import { Choices, SelectField, TextField } from './form-parts';
import { describeValues, FIELD_HINTS, FIELD_LABELS, UNIT_OPTIONS } from './wording';

interface MarkedArea {
  page: number;
  box: Box;
}

export function DetailsStep({
  label,
  pack,
  details,
  problems,
  onChange,
  onShow,
  marked,
  onBack,
  onCheck,
}: {
  label: LoadedLabel;
  pack: PackAnswers;
  details: Details;
  problems: Problems;
  onChange: (field: FieldName, changes: Partial<Detail>) => void;
  onShow: (highlight: Highlight | undefined) => void;
  marked: MarkedArea | undefined;
  onBack: () => void;
  onCheck: () => void;
}) {
  const fields = fieldsToAsk(pack);
  const open = fields.filter((field) => details[field].answer === 'unknown');
  const hasText = label.reading.lines.length > 0;
  const { source } = label;
  return (
    <form
      noValidate
      className={`stack ${styles.form}`}
      onSubmit={(event) => {
        event.preventDefault();
        onCheck();
      }}
    >
      <h1 tabIndex={-1}>Confirm the details</h1>
      {source !== 'artwork' ? (
        <p>
          We filled these in from {source === 'photo' ? 'your photos' : 'the listing'}. Compare each
          one with {source === 'photo' ? 'its picture' : 'what the page says'} and correct what is
          wrong. We are not sure about the yellow boxes, so answer those.
        </p>
      ) : hasText ? (
        <p>
          We read these from the artwork. Correct anything that is wrong, because the result is only
          as good as these answers.
        </p>
      ) : (
        <p className={styles.alert}>
          This PDF has no readable text. The text was probably turned into shapes. Add a copy with
          live text, or type each detail and mark where it is.
        </p>
      )}
      {fields.map((field) => (
        <DetailCard
          key={field}
          field={field}
          detail={details[field]}
          problem={problems[field]}
          label={label}
          marked={marked}
          onChange={(changes) => onChange(field, changes)}
          onShow={onShow}
        />
      ))}
      <p role="status">
        {open.length === 0
          ? 'Every detail has an answer.'
          : `Not sure yet: ${open.map((field) => FIELD_LABELS[field]).join(', ')}. These will need review.`}
      </p>
      <div className="actions">
        <button type="submit" className="button primary">
          Check the {source === 'listing' ? 'listing' : 'label'}
        </button>
        <button type="button" className="button" onClick={onBack}>
          Back to pack
        </button>
      </div>
    </form>
  );
}

function DetailCard({
  field,
  detail,
  problem,
  label,
  marked,
  onChange,
  onShow,
}: {
  field: FieldName;
  detail: Detail;
  problem: string | undefined;
  label: LoadedLabel;
  marked: MarkedArea | undefined;
  onChange: (changes: Partial<Detail>) => void;
  onShow: (highlight: Highlight | undefined) => void;
}) {
  const { answer, values, mark } = detail;
  const section = useRef<HTMLElement>(null);
  // What was clearly read only has to be compared with its picture.
  const [isShort, setIsShort] = useState(label.source !== 'artwork' && answer === 'present');
  const name = FIELD_LABELS[field];
  const suggestions = isHandTyped(field) ? [] : label.reading.suggestions[field];
  const markedPage = mark && label.pages[mark.evidence.page - 1];
  const isPhoto = label.source !== 'artwork';
  const thing = label.source === 'listing' ? 'listing' : 'pack';
  const others = suggestions.filter((item) => item.evidence !== mark?.evidence);
  const show = (shown = mark) =>
    onShow(shown && { ...shown.evidence, label: name, tone: 'neutral' });

  // Changing a value means the user has seen it on the pack.
  const set = (key: string) => (value: string) =>
    onChange({ answer: 'present', values: { ...values, [key]: value } });

  const text = (key: string, title: string, extra: object = {}) => (
    <TextField label={title} value={values[key] ?? ''} onChange={set(key)} {...extra} />
  );
  return (
    <section
      ref={section}
      className={`glass stack ${styles.card}`}
      data-open={answer === 'unknown'}
      aria-labelledby={`detail-${field}`}
      onFocus={() => show()}
    >
      <div className={styles.cardHead}>
        <h2 id={`detail-${field}`}>{name}</h2>
        {mark && (!isPhoto || mark.letters.state === 'measured') && (
          <p className={styles.size}>{describeLetters(mark.letters)}</p>
        )}
      </div>
      {!isShort && FIELD_HINTS[field] && <p className="hint">{FIELD_HINTS[field]}</p>}
      {isPhoto && mark && markedPage && !markedPage.isText && (
        <PhotoStrip page={markedPage} box={mark.evidence.box} name={name} />
      )}

      {isShort && !problem ? (
        <>
          <p className={styles.reading}>{describeValues(field, values)}</p>
          <button
            type="button"
            className="button small"
            onClick={() => {
              setIsShort(false);
              // The button is gone now, so the keyboard goes on at the first answer.
              requestAnimationFrame(() => section.current?.querySelector('input')?.focus());
            }}
          >
            Correct it
            <span className="visually-hidden">: {name}</span>
          </button>
        </>
      ) : (
        <>
          <Choices
            legend={
              answer !== 'unknown'
                ? `Is it on the ${thing}?`
                : mark
                  ? 'We are not sure about this one. Is it right?'
                  : field === 'originDot'
                    ? 'Is there a coloured dot on the pack?'
                    : `We did not find this. Is it on the ${thing}?`
            }
            value={answer}
            options={[
              ['present', 'Yes'],
              ['missing', `Not on the ${thing}`],
              ['unknown', 'Not sure'],
            ]}
            onChange={(value) => onChange({ answer: value as Answer })}
          />

          {answer !== 'missing' && (
            <>
              <div className="grid-2">
                {(field === 'maker' || field === 'packer' || field === 'importer') && (
                  <>
                    {text('name', 'Name')}
                    {text('address', 'Full address with PIN code', { multiline: true })}
                  </>
                )}
                {field === 'commonName' && text('text', `Name on the ${thing}`)}
                {field === 'countryOfOrigin' && text('text', 'Country')}
                {(field === 'dimensions' || field === 'bestBefore') &&
                  text('text', `Exact words on the ${thing}`)}
                {field === 'netQuantity' && (
                  <>
                    {text('amount', 'Amount', { numeric: true, problem })}
                    <SelectField
                      label="Unit"
                      value={values.unit ?? 'g'}
                      options={UNIT_OPTIONS}
                      onChange={set('unit')}
                    />
                    {text('text', `Exact words on the ${thing}`)}
                  </>
                )}
                {field === 'mrp' && (
                  <>
                    {text('rupees', 'Price in rupees', { numeric: true, problem })}
                    <Choices
                      legend="Does it say it includes all taxes?"
                      value={values.inclusive ?? 'no'}
                      options={[
                        ['yes', 'Yes'],
                        ['no', 'No'],
                      ]}
                      onChange={set('inclusive')}
                    />
                  </>
                )}
                {field === 'unitPrice' && (
                  <>
                    {text('rupees', 'Price in rupees', { numeric: true, problem })}
                    <SelectField
                      label="Per"
                      value={values.per ?? 'g'}
                      options={UNIT_OPTIONS}
                      onChange={set('per')}
                    />
                  </>
                )}
                {field === 'madeOn' && (
                  <>
                    {text('month', 'Month (1 to 12)', { numeric: true, problem })}
                    {text('year', 'Year', { numeric: true })}
                  </>
                )}
                {field === 'consumerCare' && (
                  <>
                    {text('name', 'Person or office')}
                    {text('address', 'Address', {
                      multiline: true,
                      hint: 'If the pack points to an address, such as “at the above address”, type those words.',
                    })}
                    {text('phone', 'Phone', { type: 'tel' })}
                    {text('email', 'Email', { type: 'email' })}
                  </>
                )}
                {field === 'originDot' && (
                  <>
                    <SelectField
                      label="Colour"
                      value={values.colour ?? 'green'}
                      options={[
                        ['green', 'Green'],
                        ['red', 'Red'],
                        ['brown', 'Brown'],
                        ['other', 'Another colour'],
                      ]}
                      onChange={set('colour')}
                    />
                    <Choices
                      legend="Is it at the top of the main panel?"
                      value={values.atTop ?? 'unsure'}
                      options={[
                        ['yes', 'Yes'],
                        ['no', 'No'],
                        ['unsure', 'Not sure'],
                      ]}
                      onChange={set('atTop')}
                    />
                  </>
                )}
              </div>

              {others.length > 0 && (
                <div className={styles.others}>
                  <p className="label">Other matches</p>
                  {others.map((item, i) => {
                    const other = isHandTyped(field) ? {} : valuesFrom(field, item.value);
                    return (
                      <button
                        key={i}
                        type="button"
                        className="button small"
                        onClick={() => {
                          const next = markFrom(item);
                          onChange({ answer: 'present', values: other, mark: next });
                          show(next);
                        }}
                      >
                        {item.parts
                          .map(({ line, start, end }) =>
                            label.reading.lines[line]?.line.text.slice(start, end),
                          )
                          .join(' ')}
                      </button>
                    );
                  })}
                </div>
              )}
              {field !== 'originDot' && !isPhoto && (
                <PlacePicker
                  field={field}
                  hasMark={mark !== undefined}
                  label={label}
                  marked={marked}
                  onPick={(next) => {
                    onChange({ answer: 'present', mark: next });
                    show(next);
                  }}
                />
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}

/** Lets the user show where a detail is, by choosing its line or marking an area. */
function PlacePicker({
  field,
  hasMark,
  label,
  marked,
  onPick,
}: {
  field: FieldName;
  hasMark: boolean;
  label: LoadedLabel;
  marked: MarkedArea | undefined;
  onPick: (mark: NonNullable<Detail['mark']>) => void;
}) {
  const id = useId();
  const [shapeText, setShapeText] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const { lines } = label.reading;

  const pickLine = async (index: number) => {
    const { measureDetail } = await import('../../pdf/load');
    const { page: number, line } = lines[index] as (typeof lines)[number];
    const page = label.pages[number - 1];
    const parts = [{ line, start: 0, end: line.text.length }];
    const mark = page && (await measureDetail(field, page, number, parts));
    if (mark) onPick(mark);
  };
  const measureArea = async () => {
    const page = marked && label.pages[marked.page - 1];
    if (!page) return;
    setIsBusy(true);
    try {
      const { measureMarkedShapes } = await import('../../pdf/load');
      onPick(await measureMarkedShapes(field, page, marked.page, marked.box, shapeText));
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <details className={styles.picker}>
      <summary>
        {hasMark ? 'Wrong place on the artwork?' : 'Show where it is on the artwork'}
      </summary>
      <div className="stack">
        {lines.length > 0 && (
          <div className="field">
            <label htmlFor={id}>Choose the line it is printed on</label>
            <select
              id={id}
              value=""
              onChange={(event) => void pickLine(Number(event.target.value))}
            >
              <option value="" disabled>
                Lines on the artwork
              </option>
              {lines.map(({ page, line }, i) => (
                <option key={i} value={i}>
                  {label.pages.length > 1 ? `Page ${page}: ` : ''}
                  {line.text}
                </option>
              ))}
            </select>
          </div>
        )}
        <p>
          If the text was turned into shapes, drag around that one line on the artwork with a mouse,
          then type exactly what it says.
        </p>
        <TextField label="Text in the marked area" value={shapeText} onChange={setShapeText} />
        <button
          type="button"
          className="button small"
          disabled={!marked || shapeText.trim() === '' || isBusy}
          onClick={() => void measureArea()}
        >
          Measure the marked area
        </button>
      </div>
    </details>
  );
}

function describeLetters(letters: Letters): string {
  if (letters.state !== 'measured') return 'Size not measured';
  const { errorMm } = letters;
  const mm = (value: number) =>
    errorMm === undefined ? `${value.toFixed(2)} mm` : `about ${value.toFixed(1)} mm`;
  if (letters.digitsMm !== undefined) return `Digits ${mm(letters.digitsMm)}`;
  if (letters.capitalsMm !== undefined) return `Capitals ${mm(letters.capitalsMm)}`;
  const other = letters.lowercaseMm ?? letters.otherScriptsMm;
  return other === undefined ? 'Size not measured' : `Letters ${mm(other)}`;
}
