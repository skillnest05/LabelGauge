'use client';

import { useState } from 'react';
import {
  scaleFrom,
  type PackAnswers,
  type PlacementSeen,
  type ScaleDraft,
} from '../../checker/draft';
import type { ArtworkPage, Box } from '../../pdf/artwork';
import type { FieldName } from '../../core/rules/types';
import styles from './checker.module.css';
import { FIELD_LABELS } from './wording';
import { Choices, SelectField, TextField, Tick } from './form-parts';
import { ScaleSection } from './scale-marks';

/** What the photos show, for the user to compare with the pack. */
function describePlaces({ placement, places }: PlacementSeen): string {
  const list = (fields: FieldName[]) =>
    new Intl.ListFormat('en', { type: 'conjunction' }).format(
      fields.map((field) => FIELD_LABELS[field]),
    );
  const found = places.map(list);
  if (placement === 'together') {
    return `In your photos these are close together: ${found[0]}. If the rest is there too, choose “All together”.`;
  }
  const lead =
    placement === 'printed-later-apart'
      ? 'In your photos the details printed later are in a second place.'
      : `In your photos we found details in ${places.length} places. Check whether they are really apart on the pack.`;
  return `${lead} ${found.map((names, i) => `${i + 1}: ${names}.`).join(' ')}`;
}

const mm = (value: number) => String(Math.round(value * 10) / 10);

export function PackStep({
  pack,
  onChange,
  page,
  pageNumber,
  marked,
  scales,
  seen,
  onScaleKind,
  onScale,
  onPage,
  onDone,
}: {
  pack: PackAnswers;
  onChange: (changes: Partial<PackAnswers>) => void;
  page: ArtworkPage;
  pageNumber: number;
  marked: Box | undefined;
  /** What is marked on each photo. */
  scales: readonly (ScaleDraft | undefined)[];
  /** Where the details are in the photos. */
  seen: PlacementSeen | undefined;
  onScaleKind: (kind: ScaleDraft['kind'] | undefined) => void;
  onScale: (changes: Partial<ScaleDraft>) => void;
  onPage: (page: number) => void;
  onDone: () => void;
}) {
  const [isRealSize, setIsRealSize] = useState('');
  const [showProblems, setShowProblems] = useState(false);

  const sizeProblem = (text: string) =>
    showProblems && !(Number(text) > 0) ? 'Enter a number above zero.' : undefined;
  const sizes = {
    box: [pack.heightMm, pack.widthMm],
    cylinder: [pack.heightMm, pack.circumferenceMm],
    other: [pack.surfaceCm2],
  }[pack.shape];
  const isListing = pack.source === 'listing';
  const unfinished = scales.findIndex((scale) => scale && !scaleFrom(scale));
  const isReady =
    isListing ||
    ((page.isPhoto || isRealSize === 'yes') &&
      sizes.every((size) => Number(size) > 0) &&
      unfinished === -1 &&
      pack.packedOn !== '');

  return (
    <form
      noValidate
      className={`stack ${styles.form}`}
      onSubmit={(event) => {
        event.preventDefault();
        setShowProblems(true);
        if (isReady) onDone();
        else if (unfinished !== -1) onPage(unfinished + 1);
      }}
    >
      <h1 tabIndex={-1}>Tell us about the {isListing ? 'product' : 'pack'}</h1>

      {!page.isPhoto && (
        <section className="glass stack">
          <Choices
            legend={`Page ${pageNumber} of the file is ${mm(page.widthMm)} × ${mm(page.heightMm)} mm. Is that its real printed size?`}
            value={isRealSize}
            options={[
              ['yes', 'Yes'],
              ['no', 'No'],
            ]}
            onChange={setIsRealSize}
          />
          {isRealSize === 'no' && (
            <p role="alert" className={styles.alert}>
              Letter sizes would come out wrong. Export the artwork at 100% size and add it again.
            </p>
          )}
          {showProblems && isRealSize === '' && (
            <p className="problem" role="alert">
              Answer this first, because every measurement depends on it.
            </p>
          )}
        </section>
      )}

      {!isListing && (
        <>
          <section className="glass stack">
            <h2>Main panel</h2>
            <p>
              The side a buyer sees first. Its size sets how large the letters must be.
              {page.isPhoto
                ? ' Measure it on the pack with a ruler.'
                : pack.shape === 'box' && ' You can also drag across it on the artwork.'}
            </p>
            <Choices
              legend="Pack shape"
              value={pack.shape}
              options={[
                ['box', 'Flat side'],
                ['cylinder', 'Round'],
                ['other', 'Another shape'],
              ]}
              onChange={(shape) => onChange({ shape: shape as PackAnswers['shape'] })}
            />
            <div className="grid-2">
              {pack.shape !== 'other' && (
                <TextField
                  label="Height in mm"
                  numeric
                  value={pack.heightMm}
                  problem={sizeProblem(pack.heightMm)}
                  onChange={(heightMm) => onChange({ heightMm })}
                />
              )}
              {pack.shape === 'box' && (
                <TextField
                  label="Width in mm"
                  numeric
                  value={pack.widthMm}
                  problem={sizeProblem(pack.widthMm)}
                  onChange={(widthMm) => onChange({ widthMm })}
                />
              )}
              {pack.shape === 'cylinder' && (
                <TextField
                  label="Distance around in mm"
                  numeric
                  value={pack.circumferenceMm}
                  problem={sizeProblem(pack.circumferenceMm)}
                  onChange={(circumferenceMm) => onChange({ circumferenceMm })}
                />
              )}
              {pack.shape === 'other' && (
                <TextField
                  label="Total outside surface in cm²"
                  numeric
                  value={pack.surfaceCm2}
                  problem={sizeProblem(pack.surfaceCm2)}
                  onChange={(surfaceCm2) => onChange({ surfaceCm2 })}
                />
              )}
            </div>
            {pack.shape === 'box' && marked && (
              <button
                type="button"
                className="button small"
                onClick={() => onChange({ widthMm: mm(marked[2]), heightMm: mm(marked[3]) })}
              >
                Use the marked area, {mm(marked[2])} × {mm(marked[3])} mm
              </button>
            )}
            <Choices
              legend="How are the details made?"
              value={pack.marking}
              options={[
                ['printed', 'Printed'],
                ['moulded', 'Moulded or embossed'],
              ]}
              onChange={(marking) => onChange({ marking: marking as PackAnswers['marking'] })}
            />
          </section>

          <section className="glass stack">
            <h2>Where the details are</h2>
            <p>
              The maker, quantity, price, date and contact details belong together. Only those
              printed later, such as the price and date, may be together in a second place.
            </p>
            {seen && <p>{describePlaces(seen)}</p>}
            <Choices
              legend="Where are they on the pack?"
              value={pack.placement ?? 'unsure'}
              options={[
                ['together', 'All together'],
                ['printed-later-apart', 'Price and date in a second place'],
                ['spread', 'Spread over the pack'],
                ['unsure', 'Not sure'],
              ]}
              onChange={(value) =>
                onChange({
                  placement: value === 'unsure' ? null : (value as PackAnswers['placement']),
                })
              }
            />
          </section>

          {page.isPhoto && (
            <section className="glass stack">
              <h2>Stickers and changes</h2>
              <p>
                After printing, a sticker may only lower the MRP, and the printed MRP must stay
                readable. An importer may also add a label with the details.
              </p>
              <Choices
                legend="Was a detail or the price covered or changed?"
                value={pack.stickers ?? 'unsure'}
                options={[
                  ['none', 'No'],
                  ['lowers-mrp', 'Only a lower MRP, and I can read the printed one'],
                  ['changes-details', 'Yes'],
                  ['unsure', 'Not sure'],
                ]}
                onChange={(value) =>
                  onChange({
                    stickers: value === 'unsure' ? null : (value as PackAnswers['stickers']),
                  })
                }
              />
            </section>
          )}

          {page.isPhoto && (
            <ScaleSection
              photoNumber={pageNumber}
              photoCount={scales.length}
              scale={scales[pageNumber - 1]}
              isIncomplete={showProblems && unfinished === pageNumber - 1}
              onKind={onScaleKind}
              onChange={onScale}
            />
          )}
        </>
      )}

      <section className="glass stack">
        <h2>Product</h2>
        <SelectField
          label="Type of product"
          value={pack.category}
          options={[
            ['general', 'General goods'],
            ['cosmetic', 'Soap, toothpaste, cosmetics or toiletries'],
            ['food', 'Food'],
            ['electronic', 'Electronics'],
            ['unsupported', 'Medicine, medical device or alcohol'],
          ]}
          onChange={(category) =>
            onChange({
              category: category as PackAnswers['category'],
              ...(category !== 'electronic' && { hasQrForDetails: false }),
            })
          }
        />
        <SelectField
          label="Is it one of these?"
          value={pack.special}
          options={[
            ['none', 'None of these'],
            ['incense-sticks', 'Incense sticks'],
            ['tobacco', 'Tobacco'],
            ['pan-masala', 'Pan masala'],
          ]}
          onChange={(special) => onChange({ special: special as PackAnswers['special'] })}
        />
        {!isListing && (
          <TextField
            label="First packing date"
            type="date"
            min="2024-01-01"
            value={pack.packedOn}
            hint={
              page.isPhoto
                ? 'The month printed on the pack, if we could read it. The rules in force on this date are used.'
                : 'The rules in force on this date are used.'
            }
            problem={showProblems && !pack.packedOn ? 'Choose the packing date.' : undefined}
            onChange={(packedOn) => onChange({ packedOn })}
          />
        )}
        <div>
          <Tick checked={pack.imported} onChange={(imported) => onChange({ imported })}>
            It is imported
          </Tick>
          {!pack.imported && (
            <Tick
              checked={pack.packedByAnotherCompany}
              onChange={(packedByAnotherCompany) => onChange({ packedByAnotherCompany })}
            >
              A different company packs it
            </Tick>
          )}
          <Tick
            checked={pack.mayUseWhenPacked}
            onChange={(mayUseWhenPacked) => onChange({ mayUseWhenPacked })}
          >
            It is a soap, lotion, cream (not milk cream) or camphor
          </Tick>
          {pack.category === 'electronic' && !isListing && (
            <Tick
              checked={pack.hasQrForDetails}
              onChange={(hasQrForDetails) => onChange({ hasQrForDetails })}
            >
              The pack tells buyers to scan a QR code for the other details
            </Tick>
          )}
        </div>
        <YesNoUnsure
          legend="Do buyers need to know its size?"
          hint="Yes for bed sheets, towels, sarees, foil, tissues, bags, boxes, cups and other containers."
          value={pack.sizeMatters}
          onChange={(sizeMatters) => onChange({ sizeMatters })}
        />
        {pack.category === 'general' && (
          <YesNoUnsure
            legend="Can it become unfit to eat, drink or chew after some time?"
            value={pack.goesOff}
            onChange={(goesOff) => onChange({ goesOff })}
          />
        )}
        {!isListing && (
          <YesNoUnsure
            legend="Are all the details in English, or in Hindi in Devanagari letters?"
            value={pack.inEnglishOrHindi}
            onChange={(inEnglishOrHindi) => onChange({ inEnglishOrHindi })}
          />
        )}
      </section>

      <div className="actions">
        <button type="submit" className="button primary">
          Continue to details
        </button>
        {showProblems && !isReady && isRealSize !== 'no' && (
          <p className="problem">Some answers above still need fixing.</p>
        )}
      </div>
    </form>
  );
}

/** A question whose answer may stay open, which then gives Needs review. */
function YesNoUnsure({
  legend,
  hint,
  value,
  onChange,
}: {
  legend: string;
  hint?: string;
  value: boolean | null;
  onChange: (value: boolean | null) => void;
}) {
  return (
    <div className="field">
      <Choices
        legend={legend}
        value={String(value ?? 'unsure')}
        options={[
          ['true', 'Yes'],
          ['false', 'No'],
          ['unsure', 'Not sure'],
        ]}
        onChange={(next) => onChange(next === 'unsure' ? null : next === 'true')}
      />
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}
