import type { Metadata } from 'next';
import { Link } from '../../components/link';
import styles from '../../components/site/site.module.css';
import { CARD_SIZES } from '../../site/accuracy';

export const metadata: Metadata = {
  title: 'A printed card for measuring letters',
  description:
    'Print a free card, put it beside the small print on a pack and take one photo. LabelGauge finds it and measures the height of the letters in millimetres.',
  alternates: { canonical: '/gauge-card' },
};

export default function Page() {
  return (
    <div className="wrap narrow stack page">
      <h1>Measure letters with a printed card</h1>
      <p className={styles.answer}>
        A photo does not show how large anything really is. With this card beside the small print,
        it does, and you need no ruler at the shop.
      </p>
      <div className="actions">
        <a className="button primary" href="/gauge-card.pdf" download="labelgauge-card.pdf">
          Download the card
        </a>
        <Link className="button" href="/check">
          Check a pack
        </Link>
      </div>
      <section className="stack section">
        <h2>Print it once</h2>
        <ol className={styles.numbered}>
          <li>Print the PDF on A4 at 100%, or “actual size”. Do not fit it to the page.</li>
          <li>Lay a ruler on the test line. It must be exactly 100 mm long.</li>
          <li>Cut out a card. It has the size of a bank card, so it fits in a wallet.</li>
        </ol>
      </section>
      <section className="stack section">
        <h2>Use it on a pack</h2>
        <ol className={styles.numbered}>
          <li>Hold the card flat on the same side of the pack, close to the small print.</li>
          <li>Take one sharp photo with the whole black square and the print in it.</li>
          <li>Add the photo as usual. The card is found by itself, at any angle.</li>
        </ol>
      </section>
      <section className="stack section">
        <h2>How exact it is</h2>
        <ul className={styles.bullets}>
          <li>
            On {CARD_SIZES.photos} made-up photos, {CARD_SIZES.measured} of {CARD_SIZES.details}{' '}
            details could be measured. The largest error was {CARD_SIZES.largestErrorPercent}%, and
            the check allows for it: a size that is too close to the limit gives Needs review.
          </li>
          <li>The error grows with the distance between the card and the print.</li>
          <li>
            On a bottle, hold the card upright along its side. Print that curves away from it comes
            out too narrow.
          </li>
          <li>Nobody has compared it with a ruler on many real packs yet.</li>
        </ul>
      </section>
    </div>
  );
}
