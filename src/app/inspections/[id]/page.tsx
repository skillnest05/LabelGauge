import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DeleteSection } from '../../../components/account/delete-section';
import { Report } from '../../../components/checker/report';
import { PrintButton, ReportPdfButton } from '../../../components/checker/report-buttons';
import { formatDay, formatMoment, rulesUsed } from '../../../components/dates';
import { CaseForm, PhotoSection } from '../../../components/inspections/case-sections';
import styles from '../../../components/inspections/inspections.module.css';
import { TeamTabs } from '../../../components/inspections/team-tabs';
import { InspectionList } from '../../../components/inspections/inspection-list';
import { historyWords } from '../../../components/inspections/words';
import { PageLink } from '../../../components/page-link';
import {
  aboutInspection,
  inspectionBlocks,
  inspectionTitle,
  repeatedWords,
} from '../../../reports/check-report';
import { labelDetails } from '../../../reports/details';
import { requireTeam } from '../../../server/session';

export const metadata: Metadata = {
  title: 'Inspection',
  robots: { index: false },
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { teamApi, team } = await requireTeam(`/inspections/${id}`);
  const item = await teamApi.inspectionFor(team.member, id);
  if (!item) notFound();
  const others = await teamApi.sameProduct(team.member, item);
  const repeated = repeatedWords(item, others);
  const { product, result, status, history, facts, photos } = item;
  const isSupervisor = team.member.role === 'supervisor';
  return (
    <div className="wrap narrow stack page">
      <TeamTabs current="" team={team.name} />
      <Report result={result}>
        {product}, inspected on {formatDay(item.createdAt)}. Checked against {rulesUsed(result)}.
      </Report>

      <div className="actions no-print">
        <ReportPdfButton
          name={product}
          title={inspectionTitle(item)}
          blocks={inspectionBlocks(
            item,
            team.name,
            photos.map((photo) => `/api/photos/${photo.id}`),
            others,
          )}
        />
        <a className="button" href={`/api/inspections/${id}/report`} download>
          Download for Word
        </a>
        <PrintButton />
      </div>

      <section className="stack section" aria-labelledby="about">
        <h2 id="about">About this inspection</h2>
        <Facts items={aboutInspection(item)} />
      </section>
      {item.barcode && (
        <section className="stack section" aria-labelledby="same-product">
          <h2 id="same-product">Other inspections of this product</h2>
          {repeated && <p>{repeated}</p>}
          {others.length === 0 ? (
            <p>
              {isSupervisor
                ? 'The team has no other inspection with this barcode.'
                : 'You have no other inspection with this barcode.'}
            </p>
          ) : (
            <>
              <InspectionList
                label="Other inspections of this product, newest first"
                rows={others}
                withInspector={isSupervisor}
              />
              <PageLink className="no-print" href={`/inspections?q=${item.barcode}`}>
                Show them all in the list
              </PageLink>
            </>
          )}
        </section>
      )}
      <PhotoSection inspectionId={id} photos={photos.map((photo) => photo.id)} />
      <section className="stack section" aria-labelledby="details">
        <h2 id="details">What the {facts.source === 'listing' ? 'listing' : 'label'} says</h2>
        <Facts items={labelDetails(facts, result)} />
      </section>
      <section className="stack section" aria-labelledby="history">
        <h2 id="history">History</h2>
        <ol className={styles.history}>
          {history.map((entry, i) => (
            <li key={i}>
              <strong>{historyWords(entry)}</strong>
              {entry.text && <p>{entry.text}</p>}
              <span className="hint">
                {entry.by}, {formatMoment(entry.at)}
              </span>
            </li>
          ))}
        </ol>
        <CaseForm key={status} inspectionId={id} status={status} canDecide={isSupervisor} />
      </section>
      {isSupervisor && (
        <DeleteSection
          title="Delete this inspection"
          note="Its photos and history are deleted too."
          address={`/api/inspections/${id}`}
          next="/inspections"
        />
      )}
    </div>
  );
}

function Facts({ items }: { items: { label: string; value: string }[] }) {
  return (
    <dl className={styles.facts}>
      {items.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
