import type { Metadata } from 'next';
import { EmailForm, NewPasswordForm, RecoveryForm } from '../../components/account/reset-forms';
import { sendsEmail } from '../../server/session';

export const metadata: Metadata = {
  title: 'Choose a new password',
  robots: { index: false },
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[]; error?: string | string[] }>;
}) {
  const { token, error } = await searchParams;
  if (typeof token === 'string') {
    return (
      <div className="wrap narrow stack page">
        <h1>Choose a new password</h1>
        <div className="glass sign-in">
          <NewPasswordForm token={token} />
        </div>
      </div>
    );
  }
  return (
    <div className="wrap narrow stack page">
      <h1>Choose a new password</h1>
      {error !== undefined && (
        <p className="problem">This link is too old or was used already. Ask for a new one.</p>
      )}
      <section className="stack section">
        <h2>With your recovery code</h2>
        <div className="glass sign-in">
          <RecoveryForm />
        </div>
      </section>
      {sendsEmail() ? (
        <section className="stack section">
          <h2>With an email</h2>
          <div className="glass sign-in">
            <EmailForm />
          </div>
        </section>
      ) : (
        <p>
          No code? If you are still signed in on another device, open your saved checks there and
          make one. This site does not send emails, so there is no other way back in.
        </p>
      )}
    </div>
  );
}
