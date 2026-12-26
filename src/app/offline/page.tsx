import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'No internet', robots: { index: false } };

/** The installed app shows this in place of a page that only the server has. */
export default function Page() {
  return (
    <div className="wrap narrow stack page">
      <h1>This page needs internet</h1>
      <p>
        Your account, saved checks and shared reports are not kept on this device. Connect and open
        the page again. You can still check a label now.
      </p>
      {/* A full page load, because the app keeps whole pages. */}
      <a className="button" href="/check">
        Check a label
      </a>
    </div>
  );
}
