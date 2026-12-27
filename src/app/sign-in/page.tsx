import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SignInPage } from '../../components/account/sign-in-page';
import { currentUser } from '../../server/session';
import { nextPage } from '../../site/next-page';

export const metadata: Metadata = {
  title: 'Sign in',
  robots: { index: false },
};

const REASONS = [
  [/^\/join\//, 'Sign in to join the team', 'You need an account, so your team knows who you are.'],
  [
    /^\/(?:inspections|dashboard|team)/,
    'Sign in to see inspections',
    'Inspections belong to a team. Everyone in it has their own account.',
  ],
  [
    /./,
    'Sign in to see saved checks',
    'You can check labels without an account. You need one only to save and share results.',
  ],
] as const;

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const next = nextPage((await searchParams).next);
  if (await currentUser()) redirect(next);
  const { MONGODB_URI, LABELGAUGE_MEMORY_STORE } = process.env;
  const hasAccounts = Boolean(MONGODB_URI) || LABELGAUGE_MEMORY_STORE === 'yes';
  const [, title, reason] = REASONS.find(([page]) => page.test(next)) ?? REASONS[2];
  return (
    <div className="wrap narrow stack page">
      <h1>{title}</h1>
      <p>{reason}</p>
      {hasAccounts ? (
        <SignInPage next={next} />
      ) : (
        <p className="problem">Accounts are not set up on this copy.</p>
      )}
    </div>
  );
}
