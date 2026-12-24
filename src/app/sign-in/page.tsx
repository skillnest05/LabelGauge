import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { SignInPage } from '../../components/account/sign-in-page';
import { getServer } from '../../server/server';

export const metadata: Metadata = {
  title: 'Sign in',
  robots: { index: false },
};

export default async function Page() {
  // Read first, so Next.js never builds this page ahead of time without a database.
  const sent = await headers();
  const server = await getServer();
  if (await server?.api.userIdOf(sent)) redirect('/saved');
  return (
    <div className="wrap narrow stack page">
      <h1>Sign in to see saved checks</h1>
      <p>You can check labels without an account. You need one only to save and share results.</p>
      {server ? <SignInPage /> : <p className="problem">Accounts are not set up on this copy.</p>}
    </div>
  );
}
