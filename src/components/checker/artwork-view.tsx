'use client';

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import type { ArtworkPage, Box } from '../../pdf/artwork';
import styles from './checker.module.css';

export interface Highlight {
  page: number;
  box: Box;
  label: string;
  tone: 'neutral' | 'pass' | 'review' | 'fail';
  /** The problems in the list that this place belongs to. */
  numbers?: readonly number[];
}

/** The artwork with rulers in real millimetres, and a frame around each detail. */
export function ArtworkView({
  page,
  pageNumber,
  pageCount,
  onPage,
  name = 'your artwork',
  highlights,
  active,
  onMark,
  marked,
}: {
  page: ArtworkPage;
  pageNumber: number;
  pageCount: number;
  onPage?: (page: number) => void;
  /** What this is, for people who cannot see it. */
  name?: string;
  highlights: Highlight[];
  active: Highlight | undefined;
  onMark?: (area: Box | undefined) => void;
  marked?: Box | undefined;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const from = useRef<[number, number] | undefined>(undefined);
  const { widthMm, heightMm } = page;

  useEffect(() => {
    const element = sheet.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const place = ([x, y, w, h]: Box) => ({
    left: `${(x / widthMm) * 100}%`,
    top: `${(y / heightMm) * 100}%`,
    width: `${(w / widthMm) * 100}%`,
    height: `${(h / heightMm) * 100}%`,
  });
  const at = (event: PointerEvent): [number, number] => {
    const area = event.currentTarget.getBoundingClientRect();
    const along = (value: number, size: number) => Math.min(1, Math.max(0, value / size));
    return [
      along(event.clientX - area.left, area.width) * widthMm,
      along(event.clientY - area.top, area.height) * heightMm,
    ];
  };
  const drag = (event: PointerEvent) => {
    if (!from.current || !onMark) return;
    const [x, y] = at(event);
    const [startX, startY] = from.current;
    const area: Box = [
      Math.min(x, startX),
      Math.min(y, startY),
      Math.abs(x - startX),
      Math.abs(y - startY),
    ];
    // A click or a small slip is not an area.
    onMark(area[2] > 0.5 && area[3] > 0.5 ? area : undefined);
  };

  const activeHere = active?.page === pageNumber ? active : undefined;
  return (
    <div>
      {pageCount > 1 && (
        <div className={`${styles.pages} no-print`} role="group" aria-label="Artwork page">
          {Array.from({ length: pageCount }, (_, i) => (
            <button
              key={i}
              type="button"
              className="button small"
              aria-pressed={i + 1 === pageNumber}
              onClick={() => onPage?.(i + 1)}
            >
              {page.isPhoto ? 'Photo' : 'Page'} {i + 1}
            </button>
          ))}
        </div>
      )}
      <div
        className={styles.proof}
        data-photo={page.isPhoto}
        style={{ '--ratio': widthMm / heightMm } as CSSProperties}
      >
        {!page.isPhoto && (
          <>
            <Ruler lengthMm={widthMm} side="top" pixels={width} />
            <Ruler lengthMm={heightMm} side="left" pixels={(width * heightMm) / widthMm} />
          </>
        )}
        <div
          ref={sheet}
          className={styles.sheet}
          data-markable={onMark !== undefined}
          style={{ aspectRatio: `${widthMm} / ${heightMm}` }}
          onPointerDown={(event) => {
            if (!onMark || event.button !== 0 || event.pointerType === 'touch') return;
            from.current = at(event);
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={drag}
          onPointerUp={(event) => {
            drag(event);
            from.current = undefined;
          }}
          onPointerCancel={() => (from.current = undefined)}
        >
          <PageDrawing
            page={page}
            area={[0, 0, widthMm, heightMm]}
            width={width}
            label={
              page.isPhoto
                ? `Photo ${pageNumber} of the pack`
                : pageCount > 1
                  ? `Page ${pageNumber} of ${name}`
                  : name
            }
          />
          {highlights
            .filter((highlight) => highlight.page === pageNumber)
            .map((highlight) => (
              <span
                key={highlight.label}
                className={styles.frame}
                data-tone={highlight.tone}
                style={place(highlight.box)}
              >
                {highlight.numbers && highlight.numbers.length > 0 && (
                  <span className={styles.badge}>{highlight.numbers.join(', ')}</span>
                )}
              </span>
            ))}
          {activeHere && (
            <span
              className={`${styles.frame} ${styles.activeFrame}`}
              data-tone={activeHere.tone}
              style={place(activeHere.box)}
            >
              <span className={styles.frameLabel}>{activeHere.label}</span>
            </span>
          )}
          {marked && <span className={styles.marked} style={place(marked)} />}
        </div>
      </div>
      <p className={styles.sizeNote}>
        {page.isPhoto
          ? 'A photo does not show real sizes, so letter sizes are not checked.'
          : `${Math.round(widthMm * 10) / 10} × ${Math.round(heightMm * 10) / 10} mm. The rulers show real millimetres.`}
      </p>
    </div>
  );
}

/** Draws part of a page, sharp on any screen. */
export function PageDrawing({
  page,
  area,
  width,
  label,
}: {
  page: ArtworkPage;
  area: Box;
  width: number;
  label: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [x, y, w, h] = area;

  useEffect(() => {
    if (width === 0) return;
    let isCurrent = true;
    const pixelsPerMm = (width * Math.min(3, window.devicePixelRatio)) / w;
    void page.draw([x, y, w, h], pixelsPerMm).then((drawn) => {
      const target = canvas.current;
      if (!isCurrent || !target) return;
      target.width = drawn.width;
      target.height = drawn.height;
      target.getContext('2d')?.drawImage(drawn, 0, 0);
    });
    return () => {
      isCurrent = false;
    };
  }, [page, width, x, y, w, h]);

  return <canvas ref={canvas} role="img" aria-label={label} className={styles.canvas} />;
}

/** The words next to a detail help to compare it, such as "incl. of all taxes" after a price. */
function wholeLines(page: ArtworkPage, [x, y, w, h]: Box): Box {
  const near = page.lines
    .map((line) => line.box)
    .filter(([left, top, width, height]) => {
      const middle = top + height / 2;
      return middle > y && middle < y + h && left < x + w && left + width > x;
    });
  const left = Math.min(x, ...near.map((line) => line[0]));
  const right = Math.max(x + w, ...near.map((line) => line[0] + line[2]));
  return [left, y, right - left, h];
}

/** The part of a photo that a detail was read from, so the two can be compared at a glance. */
export function PhotoStrip({ page, box, name }: { page: ArtworkPage; box: Box; name: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => setWidth(frame.current?.clientWidth ?? 0), []);

  const [x, y, w, h] = wholeLines(page, box);
  const edge = 1.5;
  const left = Math.max(0, x - edge);
  const top = Math.max(0, y - edge);
  const area: Box = [
    left,
    top,
    // A short detail is not enlarged until it is a blur.
    Math.min(page.widthMm - left, Math.max(w + 2 * edge, 60)),
    Math.min(page.heightMm - top, h + 2 * edge),
  ];
  return (
    <div ref={frame} className={styles.strip} style={{ aspectRatio: `${area[2]} / ${area[3]}` }}>
      <PageDrawing page={page} area={area} width={width} label={`${name} in your photo`} />
    </div>
  );
}

function Ruler({
  lengthMm,
  side,
  pixels,
}: {
  lengthMm: number;
  side: 'top' | 'left';
  pixels: number;
}) {
  const perMm = pixels / lengthMm;
  // Small marks only where they do not run into each other.
  const every = perMm >= 3.5 ? 1 : perMm >= 1 ? 5 : 10;
  const numbersEvery = [10, 20, 50, 100, 200].find((mm) => mm * perMm >= 26) ?? 500;
  const marks = Array.from({ length: Math.floor(lengthMm / every) + 1 }, (_, i) => i * every);
  const isTop = side === 'top';
  // Places are percentages, so the ruler still fits the artwork when a printer resizes the page.
  const along = (mm: number) => `${(mm / lengthMm) * 100}%`;
  return (
    <svg className={isTop ? styles.rulerTop : styles.rulerLeft} aria-hidden="true">
      {marks.map((mm) => {
        const at = along(mm);
        const size = mm % 10 === 0 ? 11 : mm % 5 === 0 ? 7 : 4;
        return isTop ? (
          <line key={mm} x1={at} x2={at} y1={24 - size} y2={24} />
        ) : (
          <line key={mm} y1={at} y2={at} x1={24 - size} x2={24} />
        );
      })}
      {marks
        .filter((mm) => mm > 0 && mm % numbersEvery === 0 && mm * perMm < pixels - 10)
        .map((mm) =>
          isTop ? (
            <text key={mm} x={along(mm)} y={10} textAnchor="middle">
              {mm}
            </text>
          ) : (
            <svg key={mm} y={along(mm)} overflow="visible">
              <text transform="translate(10 0) rotate(-90)" textAnchor="middle">
                {mm}
              </text>
            </svg>
          ),
        )}
    </svg>
  );
}
