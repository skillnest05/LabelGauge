import type { Metadata } from 'next';
import styles from '../../components/site/site.module.css';

export const metadata: Metadata = {
  title: 'Privacy',
  description:
    'Your artwork and photos never leave your browser. What LabelGauge keeps if you make an account and save a check, and how to delete all of it.',
  alternates: { canonical: '/privacy' },
};

export default function Page() {
  return (
    <div className="wrap narrow stack page">
      <h1>What we keep</h1>
      <p className={styles.answer}>
        Checking a label sends us nothing about it. Artwork and photos are read in your browser and
        are never uploaded.
      </p>
      <section className="stack section">
        <h2>If you save a check</h2>
        <ul className={styles.bullets}>
          <li>Your email address, and your password as a hash that cannot be turned back.</li>
          <li>The name you give the check, the details you confirmed and the other label text.</li>
          <li>The result, and links you create to share it.</li>
          <li>The network address and browser name of each sign-in, to keep your account safe.</li>
        </ul>
      </section>
      <section className="stack section">
        <h2>If you share a report</h2>
        <p>
          Anyone with the link can read the name and result for 30 days, or until you turn it off.
          They cannot see your email address or the contact details from the label.
        </p>
      </section>
      <section className="stack section">
        <h2>If you install the app</h2>
        <p>
          It keeps the public pages, the checker and the photo reader on your device, so that it
          works without internet. Your labels, photos, account and saved checks are not kept there.
        </p>
      </section>
      <section className="stack section">
        <h2>Cookies and tracking</h2>
        <p>There is one cookie, which keeps you signed in. There are no ads and no trackers.</p>
      </section>
      <section className="stack section">
        <h2>Deleting everything</h2>
        <p>
          Open Saved checks and choose “Delete your account”. Your checks, links and account are
          deleted at once and cannot be brought back.
        </p>
      </section>
    </div>
  );
}
