import { PackArt, PackName } from './pack-art';
import styles from './site.module.css';

const PASS = '#08703f';
const FAIL = '#c80067';

/** What is printed on the sample pack: words, place, size, and what the check says about it. */
const DETAILS = [
  ['Net Qty: 500 g', 6, 77, 3.7, PASS],
  ['MRP Rs 125.00 (Incl. of all taxes)', 43, 75, 1.9, FAIL],
  ['USP: Rs 0.35 per g', 43, 80.2, 3, FAIL],
  ['Mfg. Date: 11/2026', 43, 86, 3, PASS],
  ['Manufactured by: Vashmo Home Care Pvt. Ltd.,', 6, 94, 2.9, PASS],
  ['14 Residency Road, Bengaluru 560025', 6, 98.2, 2.9, undefined],
  ['Customer Care: 14 Residency Road,', 6, 107, 2.9, FAIL],
  ['Bengaluru 560025. Phone: 1800 000 4567', 6, 111.2, 2.9, undefined],
] as const;

/** Left, top, width and height of the outline around each detail that was checked. */
const OUTLINES = [
  [4.8, 73.2, 29, 5.4, PASS],
  [41.8, 72.7, 31.6, 3.2, FAIL],
  [41.8, 77, 29, 4.3, FAIL],
  [41.8, 82.6, 30, 4.6, PASS],
  [4.8, 91, 69, 8.6, PASS],
  [4.8, 104, 61, 8.6, FAIL],
] as const;

const words = DETAILS.map(([text, x, y, size]) => (
  <text key={text} x={x} y={y} fontSize={size}>
    {text}
  </text>
));

/** The sample label lifted apart: artwork, colour film, text film, and the glass that measures. */
export function FilmStack() {
  return (
    <div
      className={styles.scene}
      role="img"
      aria-label="The sample label lifted apart into its artwork, colour, text and measurements. Its MRP letters are 1.28 mm tall and need 1.5 mm. Its net quantity is large enough. Its unit price is wrong."
    >
      <div className={styles.films}>
        <svg viewBox="0 0 80 120" className={styles.sheet}>
          <PackArt />
          <g fill="#111">{words}</g>
        </svg>
        <svg viewBox="0 0 80 120" className={styles.colourFilm}>
          <circle cx="59" cy="46" r="19" fill="#009fe3" fillOpacity=".3" />
          <path d="M0 56q14.5-10 29 0t29 0q11.5-7 22-3v15H0z" fill="#009fe3" fillOpacity=".55" />
        </svg>
        <svg viewBox="0 0 80 120" className={styles.textFilm} fill={FAIL}>
          <PackName fill={FAIL} />
          {words}
        </svg>
        <svg viewBox="0 0 80 120" className={styles.measureGlass} fill="none" strokeWidth=".9">
          {OUTLINES.map(([x, y, width, height, stroke]) => (
            <rect key={y} {...{ x, y, width, height, stroke }} rx="1" />
          ))}
        </svg>
      </div>
      <p className={styles.tag}>
        <span data-tone="fail">MRP letters</span>
        <strong>1.28 mm</strong>
        1.5 mm needed
      </p>
      <p className={styles.tag}>
        <span data-tone="pass">Net quantity</span>
        <strong>2.60 mm</strong>
        Large enough
      </p>
      <p className={styles.tag}>
        <span data-tone="fail">Unit price</span>
        <strong>Rs 0.35 per g</strong>
        Should be Rs 0.25
      </p>
    </div>
  );
}
