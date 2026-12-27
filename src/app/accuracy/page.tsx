import type { Metadata } from 'next';
import styles from '../../components/site/site.module.css';
import {
  CORRECT_LABELS_WITH_REVIEW,
  FIRST_RUN,
  LABELS,
  MISTAKES,
  NOW,
  READING,
  type Score,
  PHOTOS,
  REAL_PHOTOS,
  NEW_PHOTOS,
  LATER_PHOTOS,
  LAST_ROUND,
  LATEST_PHOTOS,
  PHOTO_SIZES,
  CARD_SIZES,
  VERDICTS,
  CONFIRMED_VERDICTS,
} from '../../site/accuracy';

export const metadata: Metadata = {
  title: 'How accurate is LabelGauge?',
  description:
    'Results from 40 test labels with 33 planted mistakes: what was caught, what was missed on the first run, and what the test cannot tell you.',
  alternates: { canonical: '/accuracy' },
};

function Strip({ title, score }: { title: string; score: Score }) {
  const outcomes = [
    { tone: 'fail', words: 'marked Fail', count: score.failed },
    { tone: 'review', words: 'marked Needs review', count: score.review },
    { tone: 'missed', words: 'missed', count: score.missed },
  ];
  return (
    <div className={styles.strip}>
      <h3>{title}</h3>
      <div className={styles.patches} aria-hidden="true">
        {outcomes.flatMap(({ tone, words, count }) =>
          Array.from({ length: count }, (_, i) => (
            <span key={`${tone}${i}`} data-tone={tone} title={`One mistake ${words}`} />
          )),
        )}
      </div>
      <ul className={styles.key}>
        {outcomes.map(({ tone, words, count }) => (
          <li key={tone}>
            <span data-tone={tone} aria-hidden="true" />
            {count} {words}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Page() {
  return (
    <div className="wrap narrow stack page">
      <h1>How often LabelGauge is right</h1>
      <p className={styles.answer}>
        We drew {LABELS.total} labels and planted {LABELS.planted} mistakes in them. The first run
        caught {FIRST_RUN.failed + FIRST_RUN.review} and missed {FIRST_RUN.missed}. After fixes, it
        catches all {NOW.failed + NOW.review}. These are test labels, not packs from shops.
      </p>

      <section className="stack section" aria-labelledby="mistakes">
        <h2 id="mistakes">The {LABELS.planted} planted mistakes</h2>
        <Strip title="First run" score={FIRST_RUN} />
        <Strip title="Now" score={NOW} />
        <p>
          The fixes were made after seeing these results, so the first run is the fairer guide to a
          label LabelGauge has never seen.
        </p>
      </section>

      <section className="stack section" aria-labelledby="wrong">
        <h2 id="wrong">Details that were right</h2>
        <ul className={styles.bullets}>
          <li>
            The first run gave {FIRST_RUN.wrongFails} Fails to details that were right.{' '}
            {FIRST_RUN.correctLabelsFailed} of the {LABELS.correct} correct labels got one. Now
            there are {NOW.wrongFails === 0 ? 'none' : NOW.wrongFails}.
          </li>
          <li>
            {CORRECT_LABELS_WITH_REVIEW === LABELS.correct
              ? `All ${LABELS.correct}`
              : CORRECT_LABELS_WITH_REVIEW}{' '}
            correct labels still say Needs review somewhere. The usual reason is lowercase letters:
            the rule sets a height for “any numeral and letter” and does not say if that includes
            them.
          </li>
        </ul>
      </section>

      <section className="stack section" aria-labelledby="kinds">
        <h2 id="kinds">Each kind of mistake, now</h2>
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Mistake</th>
                <th scope="col" className={styles.number}>
                  Fail
                </th>
                <th scope="col" className={styles.number}>
                  Needs review
                </th>
              </tr>
            </thead>
            <tbody>
              {MISTAKES.map(({ rule, mistake, failed, review }) => (
                <tr key={rule}>
                  <td>{mistake}</td>
                  <td className={styles.number}>{failed}</td>
                  <td className={styles.number}>{review}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="stack section" aria-labelledby="how">
        <h2 id="how">How the test works</h2>
        <ul className={styles.bullets}>
          <li>
            There are {LABELS.correct} correct labels for different products, with different sizes
            and wording. One is partly in Hindi. Each has three copies with something wrong.
          </li>
          <li>The mistakes were written down before the first run.</li>
          <li>
            Each PDF goes through the same reading, measuring and rules as your artwork. Nobody
            corrects a detail that was read wrongly.
          </li>
          <li>
            If a detail is not on the pack, the test says so, as you would. If it is printed but was
            not found, it stays unconfirmed.
          </li>
        </ul>
      </section>

      <section className="stack section" aria-labelledby="limits">
        <h2 id="limits">What it cannot tell you</h2>
        <ul className={styles.bullets}>
          <li>
            The labels and the code have the same author, so real packs will be harder to read.
          </li>
          <li>All the text was real text. Text turned into shapes has to be typed in by hand.</li>
          <li>
            In an earlier test of reading alone, the first run read {READING.right} of{' '}
            {READING.details} details exactly right on {READING.labels} other labels. That is why
            you confirm every detail before the check.
          </li>
          <li>
            Photos are read separately. We made tilted, shaded photos of {PHOTOS.labels} other
            labels, and the first run filled in {PHOTOS.right} of {PHOTOS.boxes} boxes correctly.
            The rest were empty. Most of those were on a label in Hindi, which cannot be read from
            photos.
          </li>
          <li>
            Letters in a photo can be measured with our printed card in it, or once you mark a real
            size. With the card, {CARD_SIZES.measured} of {CARD_SIZES.details} details could be
            measured on {CARD_SIZES.photos} made-up photos, and the largest error was{' '}
            {CARD_SIZES.largestErrorPercent}%. Every error was inside the margin that the check
            leaves. With marks, on {PHOTO_SIZES.photos} made-up photos with exact marks,{' '}
            {PHOTO_SIZES.measured} of {PHOTO_SIZES.details} details could be measured. The largest
            error was {PHOTO_SIZES.largestErrorPercent}%, and the check allows for 10%. Marks made
            by hand add their own error, and no real pack has been compared with a ruler yet.
          </li>
          <li>
            Photos of real packs are much harder, because packs are curved, creased and held in a
            hand. In {REAL_PHOTOS.photos} such photos, the first run got {REAL_PHOTOS.firstRight} of{' '}
            {REAL_PHOTOS.details} printed details right. With a better reader, and changes made with
            the same photos, it now gets {REAL_PHOTOS.right} right.
          </li>
          <li>
            Expect fewer on your pack. We then used shoppers’ photos of packs that the reader had
            never seen, and counted only the first run. It got {NEW_PHOTOS.firstRight} of{' '}
            {NEW_PHOTOS.details} printed details right on {NEW_PHOTOS.photos} food packs. After
            fixes, it got {LATER_PHOTOS.firstRight} of {LATER_PHOTOS.details} on{' '}
            {LATER_PHOTOS.photos} other packs, such as creams, batteries and glue. In the latest
            seven rounds it got {LATEST_PHOTOS.firstRight} of {LATEST_PHOTOS.details} on{' '}
            {LATEST_PHOTOS.photos} more.
          </li>
          <li>
            The answers matter more than the details. We also looked at the results for the{' '}
            {VERDICTS.packs} packs of the last two rounds. LabelGauge gave the right one for{' '}
            {VERDICTS.asExpected}, with no wrong Fail and no wrong Pass. That is less than it
            sounds: no photo showed a whole pack, so the right answer was nearly always Needs
            review. The other three packs were too old for these rules, which it only knows once you
            confirm the date.
          </li>
          <li>
            Then we confirmed the details of the {CONFIRMED_VERDICTS.packs} most complete packs, as
            you would. {CONFIRMED_VERDICTS.wrongFailsFirst} of the first three got a Fail they did
            not deserve: for complaints they say “at the above address”, and LabelGauge wanted the
            address again. That was fixed, and none of the nine packs tested after it got a wrong
            Fail.
          </li>
          <li>
            The last round was the hardest, with many worn stamps and curved bottles:{' '}
            {LAST_ROUND.detailsRight} of {LAST_ROUND.details} details were right. It got{' '}
            {LAST_ROUND.namesRight} of {LAST_ROUND.names} product names and{' '}
            {LAST_ROUND.addressesRight} of {LAST_ROUND.addresses} whole addresses. Of{' '}
            {LAST_ROUND.prices} prices, the amount was right for {LAST_ROUND.amountsRight}, and
            “inclusive of all taxes” was seen too for only {LAST_ROUND.pricesRight}. Read names,
            addresses and prices yourself.
          </li>
          <li>
            In those photos,{' '}
            {NEW_PHOTOS.wrongWithoutWarning +
              LATER_PHOTOS.wrongWithoutWarning +
              LATEST_PHOTOS.wrongWithoutWarning}{' '}
            details were wrong without a warning: a last date given as the date of making, twice the
            company that made the plastic case given as the maker, twice one of two factories
            without asking which, a price of Rs 2 499 read as Rs 2, a product name where the pack
            also gives a generic name, a date read as the price, a phone number stuck to an email
            address, two addresses with a part missing, “P” for “Made in P.R.C.”, a whole address
            with two other lines in front of it, and “India For EXPORT ONLY” as the country. We
            changed the reader for all but the address with two lines too many. The rest were empty
            or marked as not sure, so check every detail.
          </li>
        </ul>
      </section>
    </div>
  );
}
