import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { Report } from '../../../components/checker/report';
import { formatDate, formatDay } from '../../../components/dates';
import { getServer } from '../../../server/server';

export const metadata: Metadata = {
  title: 'Shared label report',
  robots: { index: false, follow: false },
};

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  // Never kept from an earlier visit, because a link can be turned off.
  await connection();
  const { token } = await params;
  const shared = await (await getServer())?.api.sharedCheck(token);
  if (!shared) notFound();
  const { name, createdAt, result } = shared;
  return (
    <div className="wrap narrow stack page">
      <Report result={result}>
        {name}, checked on {formatDay(createdAt)} against the rules for packs made on{' '}
        {formatDate(result.packedOn)}.
      </Report>
      <p className="hint">
        The sizes were measured on the device of the person who shared this. We worked out the
        result from them but have not seen the artwork. This is a checking aid, not legal advice.
      </p>
      <p className="no-print">
        <Link className="button" href="/check">
          Check your own label
        </Link>
      </p>
    </div>
  );
}
