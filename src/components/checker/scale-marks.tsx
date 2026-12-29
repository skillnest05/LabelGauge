'use client';

import { Link } from '../link';
import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { ScaleDraft } from '../../checker/draft';
import type { Point } from '../../core/photo/scale';
import type { ArtworkPage, Box } from '../../pdf/artwork';
import { PageDrawing } from './artwork-view';
import styles from './checker.module.css';
import { Choices, TextField } from './form-parts';

const CORNERS = [
  'Top left corner',
  'Top right corner',
  'Bottom right corner',
  'Bottom left corner',
];
const ENDS = ['First end', 'Second end'];
/** How far an arrow key moves a mark, as a share of the photo. */
const STEP = 0.002;
const MAGNIFIER = 132;

/** Marks on a photo that can be dragged, or moved with the arrow keys. */
export function ScaleMarks({
  page,
  scale,
  onMove,
}: {
  page: ArtworkPage;
  scale: ScaleDraft;
  onMove: (points: Point[]) => void;
}) {
  const [active, setActive] = useState<number>();
  const { widthMm, heightMm } = page;
  const { points } = scale;
  const names = scale.kind === 'flat' ? CORNERS : ENDS;
  const move = (index: number, [x, y]: Point) => {
    const within = (value: number, most: number) => Math.min(most, Math.max(0, value));
    onMove(
      points.map((point, i) => (i === index ? [within(x, widthMm), within(y, heightMm)] : point)),
    );
  };
  const drag = (index: number) => (event: PointerEvent<HTMLButtonElement>) => {
    const sheet = event.currentTarget.parentElement;
    if (!sheet || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const area = sheet.getBoundingClientRect();
    move(index, [
      ((event.clientX - area.left) / area.width) * widthMm,
      ((event.clientY - area.top) / area.height) * heightMm,
    ]);
  };
  const press = (index: number) => (event: KeyboardEvent) => {
    const ways: Record<string, Point> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const way = ways[event.key];
    const [x, y] = points[index] ?? [0, 0];
    if (!way) return;
    event.preventDefault();
    const step = STEP * Math.max(widthMm, heightMm) * (event.shiftKey ? 10 : 1);
    move(index, [x + way[0] * step, y + way[1] * step]);
  };

  const shown = active === undefined ? undefined : points[active];
  const reach = Math.max(widthMm, heightMm) / 24;
  return (
    <>
      <svg
        className={styles.scaleLines}
        viewBox={`0 0 ${widthMm} ${heightMm}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <polygon points={points.map((point) => point.join(',')).join(' ')} />
      </svg>
      {points.map(([x, y], i) => (
        <button
          key={i}
          type="button"
          className={styles.handle}
          style={{ left: `${(x / widthMm) * 100}%`, top: `${(y / heightMm) * 100}%` }}
          aria-label={`${names[i] ?? ''}, ${Math.round((x / widthMm) * 100)}% across and ${Math.round((y / heightMm) * 100)}% down. Move it with the arrow keys.`}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            setActive(i);
          }}
          onPointerMove={drag(i)}
          onKeyDown={press(i)}
          onFocus={() => setActive(i)}
          onBlur={() => setActive(undefined)}
        />
      ))}
      {shown && (
        <div className={styles.magnifier} data-side={shown[0] < widthMm / 2 ? 'right' : 'left'}>
          <Magnified page={page} at={shown} reach={reach} />
        </div>
      )}
    </>
  );
}

/** The photo around a mark, because a finger hides what is under it. */
function Magnified({ page, at: [x, y], reach }: { page: ArtworkPage; at: Point; reach: number }) {
  const area: Box = [x - reach, y - reach, 2 * reach, 2 * reach];
  return <PageDrawing page={page} area={area} width={MAGNIFIER} label="The photo, enlarged" />;
}

/** Asks for one real size on a photo, so that its letters can be measured. */
export function ScaleSection({
  photoNumber,
  photoCount,
  scale,
  isIncomplete,
  onKind,
  onChange,
}: {
  photoNumber: number;
  photoCount: number;
  scale: ScaleDraft | undefined;
  /** Something is missing and the user has tried to go on. */
  isIncomplete: boolean;
  onKind: (kind: ScaleDraft['kind'] | undefined) => void;
  onChange: (changes: Partial<ScaleDraft>) => void;
}) {
  const problem = (text: string) =>
    isIncomplete && !(Number(text) > 0) ? 'Enter a number above zero.' : undefined;
  const hasSizes =
    scale &&
    (scale.kind === 'flat'
      ? Number(scale.widthMm) > 0 && Number(scale.heightMm) > 0
      : Number(scale.lengthMm) > 0);
  if (scale?.isCard) {
    return (
      <section className="stack" aria-labelledby="letter-sizes">
        <h2 id="letter-sizes">Letter sizes</h2>
        <p>
          <strong>We found your printed card</strong>
          {photoCount > 1 && ` in photo ${photoNumber}`}, so the letters around it are measured
          already.
        </p>
        <TextField
          label="Width of its black square in mm"
          numeric
          value={scale.widthMm}
          hint="30 if the card was printed at 100%. Check it once with a ruler."
          problem={problem(scale.widthMm)}
          onChange={(size) => onChange({ widthMm: size, heightMm: size })}
        />
        <button type="button" className="button small" onClick={() => onKind(undefined)}>
          Do not use the card
        </button>
      </section>
    );
  }
  return (
    <section className="stack" aria-labelledby="letter-sizes">
      <h2 id="letter-sizes">Letter sizes</h2>
      <p>
        A photo has no real sizes of its own. Put our{' '}
        <Link href="/gauge-card" target="_blank">
          printed card
        </Link>{' '}
        beside the small print before you take it, and the letters are measured for you. Without the
        card, mark something you have measured with a ruler.
        {photoCount > 1 && ' Do this for each photo that has small print.'}
      </p>
      <Choices
        legend={
          photoCount > 1
            ? `What can you mark on photo ${photoNumber}?`
            : 'What can you mark on the photo?'
        }
        value={scale?.kind ?? 'none'}
        options={[
          ['flat', 'Corners of a flat side'],
          ['line', 'A length'],
          ['none', 'Nothing'],
        ]}
        onChange={(kind) => onKind(kind === 'none' ? undefined : (kind as ScaleDraft['kind']))}
      />
      {!scale && (
        <p className="hint">Without a real size, the letter sizes will need your review.</p>
      )}
      {scale && (
        <>
          <p>
            {scale.kind === 'flat'
              ? 'Drag the four marks to the corners of the side in the photo. It may lean or be slanted.'
              : 'Drag the two marks to the ends of something straight, such as the height of the label. Hold the camera straight in front of it.'}
          </p>
          <div className="grid-2">
            {scale.kind === 'flat' ? (
              <>
                <TextField
                  label="Real height of this side in mm"
                  numeric
                  value={scale.heightMm}
                  problem={problem(scale.heightMm)}
                  onChange={(heightMm) => onChange({ heightMm })}
                />
                <TextField
                  label="Real width of this side in mm"
                  numeric
                  value={scale.widthMm}
                  problem={problem(scale.widthMm)}
                  onChange={(widthMm) => onChange({ widthMm })}
                />
              </>
            ) : (
              <TextField
                label="Real length between the marks in mm"
                numeric
                value={scale.lengthMm}
                problem={problem(scale.lengthMm)}
                onChange={(lengthMm) => onChange({ lengthMm })}
              />
            )}
          </div>
          {isIncomplete && hasSizes && (
            <p className="problem" role="alert">
              The marks on photo {photoNumber} do not fit these sizes. Put each mark on its own
              corner, and check that height and width are not mixed up.
            </p>
          )}
        </>
      )}
    </section>
  );
}
