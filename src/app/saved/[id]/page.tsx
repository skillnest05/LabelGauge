import type { Metadata } from 'next';
import { Link } from '../../../components/link';
import { notFound } from 'next/navigation';
import { DeleteSection } from '../../../components/account/delete-section';
import { ShareSection } from '../../../components/account/share-section';
import { Report } from '../../../components/checker/report';
import { CheckDownloads, PrintButton } from '../../../components/checker/report-buttons';
import { formatDay, rulesUsed } from '../../../components/dates';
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
  const { name, createdAt, result, facts, links } = check;
  return (
    <div className="wrap narrow stack page">
      <p className="no-print">
        <Link href="/saved">All saved checks</Link>
      </p>
      <Report result={result}>
        {name}, saved on {formatDay(createdAt)}. Checked against {rulesUsed(result)}.
      </Report>
      <div className="actions no-print">
        <CheckDownloads name={name} result={result} facts={facts} />
        <PrintButton />
      </div>
      <ShareSection
        checkId={id}
        links={links.map((link) => ({
          id: link.id,
          createdAt: link.createdAt.toISOString(),
          expiresAt: link.expiresAt.toISOString(),
        }))}
      />
      <DeleteSection
        title="Delete this check"
        note="Its links stop working too."
        address={`/api/checks/${id}`}
        next="/saved"
      />
    </div>
  );
}
