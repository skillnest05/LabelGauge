import type { Metadata } from 'next';
import { Link } from '../../components/link';
import { InstallButton } from '../../components/app/install-button';
import styles from '../../components/site/site.module.css';

export const metadata: Metadata = {
  title: 'Install the app',
  description:
    'Put LabelGauge on your phone or computer for free, without an app store. Steps for Android, iPhone and computers, and what works without internet.',
  alternates: { canonical: '/install' },
};

export default function Page() {
  return (
    <div className="wrap narrow stack page">
      <h1>Put LabelGauge on your phone</h1>
      <p className={styles.answer}>
        It is free and needs no app store or account. It gets its own icon, opens full screen and
        checks labels without internet.
      </p>
      <InstallButton />
      <section className="stack section">
        <h2>Android</h2>
        <ol className={styles.numbered}>
          <li>Open this page in Chrome.</li>
          <li>Tap “Install the app” above, then “Install”.</li>
          <li>If nothing happens, open the ⋮ menu and choose “Add to Home screen”.</li>
        </ol>
      </section>
      <section className="stack section">
        <h2>iPhone and iPad</h2>
        <ol className={styles.numbered}>
          <li>Open this page in Safari.</li>
          <li>Tap the Share button, the square with an arrow pointing up.</li>
          <li>Choose “Add to Home Screen”, then “Add”.</li>
          <li>Open the app once while you have internet, so it can keep its files.</li>
        </ol>
      </section>
      <section className="stack section">
        <h2>Computer</h2>
        <p>
          Open this page in Chrome or Edge and choose “Install the app” above. In Safari on a Mac,
          choose File, then “Add to Dock”.
        </p>
      </section>
      <section className="stack section">
        <h2>Without internet</h2>
        <ul className={styles.bullets}>
          <li>You can check a PDF, use both calculators and read the label rules.</li>
          <li>
            You can read photos after you have read one with internet. The first time, the app loads
            its photo reader, which is about 30 MB.
          </li>
          <li>
            Signing in, saving a check, and opening saved checks or inspections need internet.
          </li>
        </ul>
      </section>
      <section className="stack section">
        <h2>Space and privacy</h2>
        <p>
          The app first loads about 4 MB. What you check stays on your device, as on the website.{' '}
          <Link href="/privacy">What we keep</Link>
        </p>
      </section>
    </div>
  );
}
