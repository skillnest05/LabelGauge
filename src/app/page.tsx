import type { Metadata } from 'next';
import Link from 'next/link';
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
        <div className="stack">
          <h1>Check your pack artwork before you print</h1>
          <p className={styles.lead}>
            LabelGauge measures the letters on your label in millimetres, then checks the whole
            label against India’s packaged goods rules. You see what is wrong, where it is and what
            it should be.
          </p>
          <div className="actions">
            <Link className="button primary" href="/check">
              Check a label
            </Link>
            <Link className="button browser-only" href="/install" prefetch={false}>
              Install the app
            </Link>
          </div>
          <p>Free, with no account. Use artwork, photos of a pack or the sample label.</p>
        </div>
        <SizeDemo />
      </div>

      <section className={`${styles.band} ${styles.cyan}`} aria-labelledby="private">
        <div className={`wrap ${styles.split}`}>
          <h2 id="private">Your artwork stays on your device</h2>
          <div className="stack">
            <p className={styles.lead}>
              The PDF is opened, measured and checked inside your browser. It is never uploaded, so
              an unreleased design stays private.
            </p>
            <p>Photos of a pack are read the same way, on your own device.</p>
            <p>
              If you choose to save a check, we keep the details you confirmed and the result, not
              the artwork.{' '}
              <Link href="/privacy" prefetch={false}>
                What we keep
              </Link>
            </p>
          </div>
        </div>
      </section>

      <section className={`wrap ${styles.part} ${styles.split}`} aria-labelledby="how">
        <h2 id="how">From artwork to a corrected panel</h2>
        <ol className={styles.steps}>
          <li>
            <h3>Add your PDF</h3>
            <p>
              It reads the text and measures the real shape of each letter, in English and Hindi.
            </p>
          </li>
          <li>
            <h3>Confirm what it found</h3>
            <p>
              The MRP, net quantity, dates and addresses are filled in for you. Nothing is judged
              until you say it is right.
            </p>
          </li>
          <li>
            <h3>Fix and print</h3>
            <p>
              Each problem shows the size or price you have and the one you need. You can download a
              corrected details panel as a PDF or SVG and place it in your design.
            </p>
          </li>
        </ol>
      </section>

      <section className={styles.band} aria-labelledby="checks">
        <div className="wrap stack">
          <h2 id="checks">{RULES.length} checks, each with its rule</h2>
          <p>Rules change, so each label is checked against the ones for its packing date.</p>
          <ul className={styles.columns}>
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
      </section>

      <section className={`wrap ${styles.part} ${styles.split}`} aria-labelledby="limits">
        <h2 id="limits">What it cannot do</h2>
        <ul className={styles.bullets}>
          <li>It is a checking aid, not legal advice or government approval.</li>
          <li>
            It measures letters only in a PDF with text or drawn shapes. From photos of a pack it
            fills in the details, but a photo does not show real sizes.
          </li>
          <li>
            Food, cosmetics and medicines also follow other laws. It checks only the packaged goods
            rules and tells you where another law applies.
          </li>
          <li>
            When it cannot be sure, it says “Needs review” instead of guessing. Food and cosmetics
            always get at least one.
          </li>
        </ul>
      </section>

      <section className={`${styles.band} ${styles.cyan}`} aria-labelledby="tools">
        <div className={`wrap ${styles.split}`}>
          <h2 id="tools">Only need one number?</h2>
          <ul className={styles.bullets}>
            <li>
              <Link href="/tools/unit-price-calculator" prefetch={false}>
                Unit price calculator
              </Link>
              : the price per gram, ml or piece to print on the pack.
            </li>
            <li>
              <Link href="/tools/label-text-size" prefetch={false}>
                Label text size
              </Link>
              : the smallest letters allowed on your panel, in mm and points.
            </li>
          </ul>
        </div>
      </section>
    </>
  );
}
