import type { Metadata } from 'next';
import Link from 'next/link';
import { AccountSection } from '../../components/account/account-section';
import { VerdictIcon } from '../../components/checker/report';
import { VERDICT_WORDS } from '../../components/checker/wording';
import { formatDay } from '../../components/dates';
import type { CheckResult } from '../../core/rules';
import { requireUser } from '../../server/session';

export const metadata: Metadata = {
  title: 'Saved checks',
  robots: { index: false },
};

const toneOf = (result: CheckResult) =>
  result.status === 'checked' ? result.verdict : 'not-applicable';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string | string[] }>;
}) {
  const { cursor } = await searchParams;
  const { api, userId } = await requireUser();
  const isCursor = typeof cursor === 'string' && /^\d{1,15}-[0-9a-f]{24}$/.test(cursor);
  const { checks, next } = await api.listFor(userId, isCursor ? cursor : undefined);
  return (
    <div className="wrap narrow stack page">
      <h1>Saved checks</h1>
      {checks.length === 0 ? (
        <p>
          Nothing saved yet. <Link href="/check">Check a label</Link> and choose “Save the check” on
          the result.
        </p>
      ) : (
        <ul className="rows">
          {checks.map(({ id, name, createdAt, result }) => (
            <li key={id}>
              <VerdictIcon verdict={toneOf(result)} />
              <span className="grow">
                <Link href={`/saved/${id}`}>{name}</Link>
                <span className="hint">Saved on {formatDay(createdAt)}</span>
              </span>
              <strong>{VERDICT_WORDS[toneOf(result)]}</strong>
            </li>
          ))}
        </ul>
      )}
      <div className="actions">
        {isCursor && (
          <Link className="button" href="/saved">
            Newest checks
          </Link>
        )}
        {next && (
          <Link className="button" href={`/saved?cursor=${next}`}>
            Older checks
          </Link>
        )}
      </div>
      <AccountSection />
    </div>
  );
}
