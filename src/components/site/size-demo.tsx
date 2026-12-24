'use client';

import { useState } from 'react';
import { DEMO_PANEL, demoFinding } from '../../site/demo';
import styles from './site.module.css';
import { Verdict } from './verdict';

const START_MM = 2;
const NEEDED_MM = 1.5;
/** Digit height of the font in the drawing, as a share of its size. */
const DIGIT_SHARE = 0.668;
const ZOOM = 9;

/** The sample pack with an MRP that can be resized, checked by the same rules as real artwork. */
export function SizeDemo() {
  const [letterMm, setLetterMm] = useState(START_MM);
  const finding = demoFinding(letterMm);
  const fontMm = letterMm / DIGIT_SHARE;
  // The frame ends after the price, which is 7.2 times as wide as the font is tall.
  const frameMm = 7.2 * fontMm + 2.2;
  const { widthMm, heightMm } = DEMO_PANEL;
  const marks = (length: number) => Array.from({ length: length / 2 + 1 }, (_, i) => i * 2);

  return (
    <div className={styles.demo}>
      <svg viewBox="0 0 150 131" role="img" aria-label="A sample pack with its MRP magnified">
        <rect width={widthMm + 10} height={heightMm + 10} fill="#ffe100" stroke="#000" />
        {marks(widthMm).map((mm) => (
          <path
            key={mm}
            d={`M${mm + 9.5} 9.5v${mm % 10 === 0 ? -5 : -2.5}`}
            stroke="#000"
            strokeWidth=".4"
          />
        ))}
        {marks(heightMm).map((mm) => (
          <path
            key={mm}
            d={`M9.5 ${mm + 9.5}h${mm % 10 === 0 ? -5 : -2.5}`}
            stroke="#000"
            strokeWidth=".4"
          />
        ))}
        <g transform="translate(9.5 9.5)">
          <path d="M0 0h80v120H0z" fill="#fff" stroke="#000" strokeWidth=".8" />
          <path d="M0 0h80v60H0z" fill="#1f3fae" />
          <circle cx="58" cy="40" r="16" fill="#ffd21f" />
          <circle cx="58" cy="40" r="11" fill="#fff" />
          <circle cx="58" cy="40" r="7" fill="#ff5a3c" />
          <path d="M0 51q14.5-9 29 0t29 0 29 0v9H0z" fill="#7fd6ff" clipPath="inset(0 7px 0 0)" />
          <text x="6" y="16" className={styles.brand}>
            Vashmo
          </text>
          <text x="6" y="24" fontSize="5" fontWeight="700" fill="#ffd21f">
            Dishwash Powder
          </text>
          <text x="6" y="70" fontSize="4.4">
            Net Qty: 500 g
          </text>
          <text x="6" y="78" fontSize={fontMm}>
            MRP Rs 125.00 (incl. of all taxes)
          </text>
          <path
            d={`M4.5 74h${frameMm}v5.8h-${frameMm}z`}
            fill="none"
            stroke="#000"
            strokeWidth=".7"
          />
        </g>
        <path
          d={`M${14 + frameMm} 89.3 62 97.4M${14 + frameMm} 83.5 62 73`}
          stroke="#000"
          strokeWidth=".7"
        />
        <path d="M64.5 75.5h85v51h-85z" />
        <path d="M62 73h84.5v50H62z" fill="#fff" stroke="#000" strokeWidth="1.2" />
        <svg x="62.6" y="73.6" width="83.3" height="48.8" viewBox="0 0 83.3 48.8">
          <path d={`M0 ${38 - NEEDED_MM * ZOOM}h84v${NEEDED_MM * ZOOM}H0z`} fill="#dff3fb" />
          <path
            d={`M7 ${38 - NEEDED_MM * ZOOM}v${NEEDED_MM * ZOOM}M4.5 ${38 - NEEDED_MM * ZOOM}h5M4.5 38h5`}
            stroke="#00587c"
            strokeWidth="1.2"
          />
          <text x="13" y="38" fontSize={fontMm * ZOOM}>
            125.00
          </text>
          <text x="4.5" y="46" fontSize="5" fontWeight="700" fill="#00587c">
            Blue band: the {NEEDED_MM} mm needed
          </text>
        </svg>
      </svg>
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
  );
}
