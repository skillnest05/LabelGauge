'use client';

import { useState, type ReactNode } from 'react';
import { DEMO_PANEL, demoFinding } from '../../site/demo';
import { PackArt } from './pack-art';
import styles from './site.module.css';
import { Verdict } from './verdict';

const START_MM = 2;
const NEEDED_MM = 1.5;
/** Digit height of the font in the drawing, as a share of its size. */
const DIGIT_SHARE = 0.715;
const ZOOM = 8;
/** The centre of the magnifier, and the line that its digits stand on. */
const [LENS_X, LENS_Y] = [131, 66];
const LINE_Y = LENS_Y + 9;

/** A mark every 2 mm along the top and the side, longer at each centimetre. One path loads faster. */
const marks = (length: number, draw: (mm: number, size: number) => string) =>
  Array.from({ length: length / 2 + 1 }, (_, i) => draw(i * 2 + 9.5, i % 5 === 0 ? -5 : -2.5));
const RULERS = [
  ...marks(DEMO_PANEL.widthMm, (mm, size) => `M${mm} 9.5v${size}`),
  ...marks(DEMO_PANEL.heightMm, (mm, size) => `M9.5 ${mm}h${size}`),
].join('');

/** The sample pack with an MRP that can be resized, checked by the same rules as real artwork. */
export function SizeDemo({ children }: { children: ReactNode }) {
  const [letterMm, setLetterMm] = useState(START_MM);
  const finding = demoFinding(letterMm);
  const fontMm = letterMm / DIGIT_SHARE;
  // The frame ends after the price, which is 7.1 times as wide as the font is tall.
  const frameMm = 7.1 * fontMm + 2.4;
  const { widthMm, heightMm } = DEMO_PANEL;
  const neededTop = LINE_Y - NEEDED_MM * ZOOM;

  return (
    <div className={`glass ${styles.demo}`}>
      <svg viewBox="0 0 184 131" role="img" aria-label="A sample pack with its MRP magnified">
        <path d={RULERS} stroke="#43566a" strokeWidth=".4" />
        <g transform="translate(9.5 9.5)">
          <PackArt />
          <text x="6" y="100" fontSize="3.7">
            Net Qty: 500 g
          </text>
          <text x="6" y="82" fontSize={fontMm}>
            MRP Rs 125.00 (Incl. of all taxes)
          </text>
          <path d="M6 91h52M6 108h44M6 113h48" stroke="#c3d1df" strokeWidth="1.6" />
          <path
            d={`M0 0h${widthMm}v${heightMm}H0z`}
            fill="none"
            stroke="#c3d1df"
            strokeWidth=".4"
          />
        </g>
        <g stroke="#009fe3" strokeWidth=".7" fill="none">
          <rect x="14.3" y="87.2" width={frameMm} height="5.6" rx="1" />
          <path d={`M${14.3 + frameMm} 87.2 86 42M${14.3 + frameMm} 92.8 104 109`} />
        </g>
        <circle cx={LENS_X} cy={LENS_Y} r="51" fill="#fff" stroke="#1d2733" strokeWidth="2.4" />
        <clipPath id="lens">
          <circle cx={LENS_X} cy={LENS_Y} r="49.8" />
        </clipPath>
        <g clipPath="url(#lens)">
          <path
            d={`M80 ${neededTop}h102v${NEEDED_MM * ZOOM}H80z`}
            fill="#009fe3"
            fillOpacity=".22"
          />
          <path d={`M80 ${neededTop}h102M80 ${LINE_Y}h102`} stroke="#00587c" strokeWidth=".5" />
          <text x={LENS_X} y={LINE_Y} fontSize={fontMm * ZOOM} textAnchor="middle">
            125.00
          </text>
          <text x={LENS_X} y={LINE_Y + 12} fontSize="5" textAnchor="middle" fill="#00587c">
            The blue band is {NEEDED_MM} mm
          </text>
        </g>
      </svg>
      <div className="stack">
        {children}
        <div className={styles.controls}>
          <label htmlFor="letter-height">Drag to resize the MRP: {letterMm.toFixed(1)} mm</label>
          <input
            id="letter-height"
            type="range"
            min="0.8"
            max="2.6"
            step="0.1"
            value={letterMm}
            aria-valuetext={`${letterMm.toFixed(1)} mm`}
            onChange={(event) => setLetterMm(Number(event.target.value))}
          />
          <p role="status">
            <Verdict verdict={finding.verdict} /> {finding.message}
          </p>
        </div>
      </div>
    </div>
  );
}
