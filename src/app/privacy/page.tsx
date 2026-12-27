import type { Metadata } from 'next';
import styles from '../../components/site/site.module.css';
import { sendsEmail } from '../../server/session';

export const metadata: Metadata = {
  title: 'Privacy',
  description:
    'Artwork never leaves your browser, and photos only if you add them to an inspection. What LabelGauge keeps with an account, and how to delete it.',
  alternates: { canonical: '/privacy' },
};

export default function Page() {
  return (
    <div className="wrap narrow stack page">
      <h1>What we keep</h1>
      <p className={styles.answer}>
        Checking a label sends us nothing about it. Artwork is never uploaded. Photos are uploaded
        only when you add them to an inspection for your team.
      </p>
      <section className="stack section">
        <h2>If you give a link to a listing</h2>
        <p>
          Our server opens that one page, sends its text to your browser and keeps neither. To stop
          misuse it counts the links from each network address for an hour, under a scrambled form
          of the address. Pasted text and screenshots are not sent at all.
        </p>
      </section>
      <section className="stack section">
        <h2>If you save a check</h2>
        <ul className={styles.bullets}>
          <li>Your email address, and your password as a hash that cannot be turned back.</li>
          <li>
            Your recovery code, also only as a hash, so we cannot tell it to you again. Without it,
            nobody can get back into an account whose password is lost.
          </li>
          <li>The name you give the check, the details you confirmed and the other label text.</li>
          <li>The result, and links you create to share it.</li>
          <li>The network address and browser name of each sign-in, to keep your account safe.</li>
        </ul>
        {sendsEmail() && (
          <p>
            Emails about your password and your address go through Brevo, which sees your email
            address and the email. We send no others.
          </p>
        )}
      </section>
      <section className="stack section">
        <h2>If you share a report</h2>
        <p>
          Anyone with the link can read the name and result for 30 days, or until you turn it off.
          They cannot see your email address or the contact details from the label.
        </p>
      </section>
      <section className="stack section">
        <h2>If you record inspections</h2>
        <ul className={styles.bullets}>
          <li>
            We keep the product, maker, barcode, shop, place, notes and result, your name in the
            team, and the photos you add. Photos are made smaller first, which also removes the
            place and camera details that phones hide in them.
          </li>
          <li>
            You and the supervisors of your team can see them. Other inspectors and other teams
            cannot. Whoever has a downloaded report can read all of it.
          </li>
          <li>
            Inspections belong to the team. If you leave, they stay. If you delete your account,
            your name is taken off them. If you were the only member, everything is deleted.
          </li>
          <li>Do not add photos of people, or of papers that show private details.</li>
        </ul>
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
          deleted at once and cannot be brought back. The only supervisor of a team first has to
          make someone else a supervisor.
        </p>
      </section>
    </div>
  );
}
