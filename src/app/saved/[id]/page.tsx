import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DeleteCheck } from '../../../components/account/delete-check';
import { ShareSection } from '../../../components/account/share-section';
import { Report } from '../../../components/checker/report';
import { formatDate, formatDay } from '../../../components/dates';
import { requireUser } from '../../../server/session';

export const metadata: Metadata = {
  title: 'Saved check',
  robots: { index: false },
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { api, userId } = await requireUser();
  const check = await api.checkFor(userId, id);
  if (!check) notFound();
  const { name, createdAt, result, links } = check;
  return (
    <div className="wrap narrow stack page">
      <p className="no-print">
        <Link href="/saved">All saved checks</Link>
      </p>
      <Report result={result}>
        {name}, saved on {formatDay(createdAt)}. Checked against the rules for packs made on{' '}
        {formatDate(result.packedOn)}.
      </Report>
      <ShareSection
        checkId={id}
        links={links.map((link) => ({
          id: link.id,
          createdAt: link.createdAt.toISOString(),
          expiresAt: link.expiresAt.toISOString(),
        }))}
      />
      <DeleteCheck checkId={id} />
    </div>
  );
}
