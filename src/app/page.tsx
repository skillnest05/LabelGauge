import type { Metadata } from 'next';
import Link from 'next/link';
import { FilmStack } from '../components/site/film-stack';
import { JsonLd } from '../components/site/json-ld';
import { SizeDemo } from '../components/site/size-demo';
import styles from '../components/site/site.module.css';
import { RULES } from '../core/rules';
import { GUIDES } from '../site/guides';
import { SITE_URL } from '../site/url';

const DESCRIPTION =
  "Check pack artwork against India's packaged goods label rules before you print. Letters measured in millimetres, in your browser. Free, no account needed.";

export const metadata: Metadata = {
  title: { absolute: 'LabelGauge: check Indian pack labels before you print' },
  description: DESCRIPTION,
  alternates: { canonical: '/' },
};

export default function Home() {
  return (
    <>
      <JsonLd
        data={{
          '@type': 'WebApplication',
          name: 'LabelGauge',
          url: SITE_URL,
          description: DESCRIPTION,
          applicationCategory: 'BusinessApplication',
          operatingSystem: 'Any modern web browser',
          offers: { '@type': 'Offer', price: 0, priceCurrency: 'INR' },
          creator: {
            '@type': 'Organization',
            name: 'SKILLNEST',
            url: 'https://skillnest-beige.vercel.app',
          },
        }}
      />
      <div className={`wrap ${styles.hero}`}>
        <div>
          <h1>See through your label before you print it</h1>
          <p>
            LabelGauge lifts the text off your artwork, measures each letter in millimetres and
            holds it up to India’s packaged goods rules.
          </p>
          <div className="actions">
            <Link className="button primary" href="/check">
              Check a label
            </Link>
            <Link className="button browser-only" href="/install" prefetch={false}>
              Install the app
            </Link>
          </div>
          <p className="hint">Free, with no account. Try it with our sample label.</p>
        </div>
        <FilmStack />
      </div>

      <section className={`wrap ${styles.part}`} aria-labelledby="try">
        <SizeDemo>
          <h2 id="try">How small is too small?</h2>
          <p>
            On this pack the letters must be at least 1.5 mm tall. Make the price smaller and watch
            the answer change. Your label is checked by the same rules.
          </p>
        </SizeDemo>
      </section>

      <section className={`wrap ${styles.part}`} aria-labelledby="how">
        <h2 id="how">From artwork to a corrected panel</h2>
        <ol className={styles.steps}>
          <li>
            <svg viewBox="0 0 220 96" aria-hidden="true">
              <path d="M12 31.7v34.3M6 31.7h12M6 66h12" stroke="#00587c" strokeWidth="2" />
              <path d="M28 31.7h182M28 66h182" stroke="#00587c" strokeDasharray="3 4" />
              <text x="32" y="66" fontSize="48">
                125.00
              </text>
              <text x="5" y="88" fontSize="13" fill="#00587c">
                1.28 mm
              </text>
            </svg>
            <h3>1. Add your PDF</h3>
            <p>
              It reads the text and measures the real shape of each letter, in English and Hindi.
              You can also use photos of a pack.
            </p>
          </li>
          <li>
            <svg viewBox="0 0 220 96" aria-hidden="true">
              <rect x="1" y="26" width="138" height="42" rx="11" fill="#fff" stroke="#687d93" />
              <text x="14" y="53" fontSize="17">
                Rs 125.00
              </text>
              <rect x="150" y="26" width="60" height="42" rx="21" fill="#1d2733" />
              <text x="180" y="53" fontSize="16" textAnchor="middle" fill="#fff">
                Yes
              </text>
              <text x="1" y="16" fontSize="13" fontWeight="600">
                MRP
              </text>
            </svg>
            <h3>2. Confirm what it found</h3>
            <p>
              The MRP, net quantity, dates and addresses are filled in for you. Nothing is judged
              until you say it is right.
            </p>
          </li>
          <li>
            <svg viewBox="0 0 220 96" aria-hidden="true">
              <rect x="1" y="10" width="208" height="76" rx="8" fill="#fff" stroke="#c3d1df" />
              <text x="14" y="38" fontSize="18" fontWeight="600">
                MRP Rs 125.00
              </text>
              <text x="14" y="57" fontSize="12">
                Unit price Rs 0.25 per g
              </text>
              <path d="M14 70h150" stroke="#c3d1df" strokeWidth="3" />
              <circle cx="196" cy="22" r="17" fill="#08703f" />
              <path d="m188 22 6 6 10-11" stroke="#fff" strokeWidth="3" fill="none" />
            </svg>
            <h3>3. Fix and print</h3>
            <p>
              Each problem shows what you have and what you need. Download a corrected panel as a
              PDF or SVG and place it in your design.
            </p>
          </li>
        </ol>
      </section>

      <section className={styles.device} aria-labelledby="private">
        <div className="wrap">
          <div>
            <h2 id="private">Your artwork stays on your device</h2>
            <p>
              The PDF or photo is opened, measured and checked inside your browser. It is never
              uploaded, so an unreleased design stays private.
            </p>
          </div>
          <dl>
            <div>
              <dt>Stays with you, always</dt>
              <dd>Your artwork, your photos and every measurement</dd>
            </div>
            <div>
              <dt>Sent only if you save a check</dt>
              <dd>
                The details you confirmed, the other label text and the result.{' '}
                <Link href="/privacy" prefetch={false}>
                  What we keep
                </Link>
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <section className={`wrap ${styles.part} ${styles.rules}`} aria-labelledby="checks">
        <div>
          <h2 id="checks">{RULES.length} checks, each with its rule</h2>
          <p>Rules change, so each label is checked against the ones for its packing date.</p>
          <ul className={`glass ${styles.columns}`}>
            {RULES.map(({ id, title }) => {
              const guide = GUIDES.find(({ rules }) => rules.includes(id));
              return (
                <li key={id}>
                  {guide ? (
                    <Link href={`/rules/${guide.slug}`} prefetch={false}>
                      {title}
                    </Link>
                  ) : (
                    title
                  )}
                </li>
              );
            })}
          </ul>
        </div>
        <section aria-labelledby="limits">
          <h2 id="limits">What it cannot do</h2>
          <ul className={styles.bullets}>
            <li>It is a checking aid, not legal advice or government approval.</li>
            <li>A photo does not show real sizes, so letters are measured only in a PDF.</li>
            <li>
              Food, cosmetics and medicines also follow other laws. It tells you where another law
              applies.
            </li>
            <li>
              When it cannot be sure, it says “Needs review” instead of guessing. Food and cosmetics
              always get at least one.
            </li>
          </ul>
        </section>
      </section>

      <section className={`wrap ${styles.part}`} aria-labelledby="tools">
        <h2 id="tools">Only need one number?</h2>
        <ul className={styles.tools}>
          <li className="glass">
            <h3>
              <Link href="/tools/unit-price-calculator" prefetch={false}>
                Unit price calculator
              </Link>
            </h3>
            <strong>Rs 0.25 per g</strong>
            <p>The unit price to print when 500 g costs Rs 125.</p>
          </li>
          <li className="glass">
            <h3>
              <Link href="/tools/label-text-size" prefetch={false}>
                Label text size
              </Link>
            </h3>
            <strong>1.5 mm tall</strong>
            <p>The smallest letters allowed on a main panel of 120 × 80 mm.</p>
          </li>
        </ul>
      </section>
    </>
  );
}
