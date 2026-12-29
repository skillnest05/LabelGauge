import type { Metadata } from 'next';
import Form from 'next/form';
import { FormStatus } from '../../components/form-status';
import { PageLink } from '../../components/page-link';
import { AccountSection } from '../../components/account/account-section';
import { VerdictIcon } from '../../components/checker/report';
import { VERDICT_WORDS } from '../../components/checker/wording';
import { formatDay } from '../../components/dates';
import type { CheckResult } from '../../core/rules';
import { requireUser, sendsEmail } from '../../server/session';

export const metadata: Metadata = {
  title: 'Saved checks',
  robots: { index: false },
};

const toneOf = (result: CheckResult) =>
  result.status === 'checked' ? result.verdict : 'not-applicable';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string | string[]; q?: string | string[] }>;
}) {
  const { cursor, q } = await searchParams;
  const search = typeof q === 'string' ? q.slice(0, 200) : '';
  const { api, accountApi, userId } = await requireUser();
  const isCursor = typeof cursor === 'string' && /^\d{1,15}-[0-9a-f]{24}$/.test(cursor);
  const [{ checks, next }, account] = await Promise.all([
    api.listFor(userId, isCursor ? cursor : undefined, search),
    accountApi.accountFor(userId),
  ]);
  const pageAt = (from?: string) => {
    const query = new URLSearchParams({
      ...(search && { q: search }),
      ...(from && { cursor: from }),
    });
    return query.size === 0 ? '/saved' : `/saved?${query}`;
  };
  return (
    <div className="wrap narrow stack page">
      <h1>Saved checks</h1>
      {(checks.length > 0 || search) && (
        <Form key={search} action="/saved" role="search" className="copy field">
          <label className="visually-hidden" htmlFor="search">
            Search by name
          </label>
          <input
            id="search"
            name="q"
            type="search"
            placeholder="Search by name"
            defaultValue={search}
          />
          <FormStatus />
          <button type="submit" className="button">
            Search
          </button>
        </Form>
      )}
      {checks.length === 0 && search ? (
        <p role="status">
          No saved check has this name. <PageLink href="/saved">Show all saved checks</PageLink>
        </p>
      ) : checks.length === 0 ? (
        <p>
          Nothing saved yet. <PageLink href="/check">Check a label</PageLink> and choose “Save the
          check” on the result.
        </p>
      ) : (
        <ul className="rows">
          {checks.map(({ id, name, createdAt, result }) => (
            <li key={id}>
              <VerdictIcon verdict={toneOf(result)} />
              <span className="grow">
                <PageLink href={`/saved/${id}`}>{name}</PageLink>
                <span className="hint">Saved on {formatDay(createdAt)}</span>
              </span>
              <strong>{VERDICT_WORDS[toneOf(result)]}</strong>
            </li>
          ))}
        </ul>
      )}
      <div className="actions">
        {isCursor && (
          <PageLink className="button" href={pageAt()}>
            Newest checks
          </PageLink>
        )}
        {next && (
          <PageLink className="button" href={pageAt(next)}>
            Older checks
          </PageLink>
        )}
      </div>
      {account && <AccountSection account={account} sendsEmail={sendsEmail()} />}
    </div>
  );
}
