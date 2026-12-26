import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SignInPage } from '../../components/account/sign-in-page';
import { currentUser } from '../../server/session';

export const metadata: Metadata = {
  title: 'Sign in',
  robots: { index: false },
};

export default async function Page() {
  if (await currentUser()) redirect('/saved');
  const { MONGODB_URI, LABELGAUGE_MEMORY_STORE } = process.env;
  const hasAccounts = Boolean(MONGODB_URI) || LABELGAUGE_MEMORY_STORE === 'yes';
  return (
    <div className="wrap narrow stack page">
      <h1>Sign in to see saved checks</h1>
      <p>You can check labels without an account. You need one only to save and share results.</p>
      {hasAccounts ? (
        <SignInPage />
      ) : (
        <p className="problem">Accounts are not set up on this copy.</p>
      )}
    </div>
  );
}
