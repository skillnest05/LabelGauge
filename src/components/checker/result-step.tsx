'use client';

import { requiredLetterMm, type CheckResult, type LabelFacts } from '../../core/rules';
import type { LoadedLabel } from '../../pdf/load';
import { SaveSection } from '../account/save-section';
import { formatDate, rulesUsed } from '../dates';
import type { Highlight } from './artwork-view';
import styles from './checker.module.css';
import { PanelSection } from './panel-section';
import { Report } from './report';
import { CheckDownloads, PrintButton } from './report-buttons';

export function ResultStep({
  facts,
  result,
  fileName,
  label,
  active,
  onShow,
  onEdit,
  onStartAgain,
}: {
  facts: LabelFacts;
  result: CheckResult;
  fileName: string;
  label: LoadedLabel;
  active: Highlight | undefined;
  onShow: (highlight: Highlight | undefined) => void;
  onEdit: () => void;
  onStartAgain: () => void;
}) {
  const { commonName } = facts.fields;
  const page = label.pages[0];
  // The width of a photo says nothing about the pack.
  const artworkWidthMm = page && !page.isPhoto ? page.widthMm : 0;
  const hasPanel = result.status === 'checked' && facts.source !== 'listing';
  const name =
    (commonName.state === 'present' && commonName.value.text) || fileName.replace(/\.pdf$/i, '');
  return (
    <div className={`stack ${styles.form}`}>
      <Report
        result={result}
        requiredMm={requiredLetterMm(facts)}
        pages={label.pages}
        active={active}
        onShow={onShow}
        actions={
          <div className="actions no-print">
            {hasPanel && (
              <a className="button primary" href="#corrected-panel">
                Get a corrected panel
              </a>
            )}
            <a className="button" href="#save-check">
              Save this check
            </a>
            <CheckDownloads name={name} result={result} facts={facts} />
            <PrintButton />
          </div>
        }
      >
        {fileName}, checked against {rulesUsed(result)}.
      </Report>

      {hasPanel && (
        <PanelSection
          facts={facts}
          packedOn={result.packedOn}
          suggestedWidthMm={Math.min(Math.max(artworkWidthMm, 60), 120)}
          onEdit={onEdit}
        />
      )}
      <SaveSection
        facts={facts}
        packedOn={result.packedOn}
        suggestedName={name}
        pages={label.pages}
        scannedBarcode={label.barcode}
        link={label.link}
      />

      <div className="actions no-print">
        <button type="button" className="button" onClick={onEdit}>
          Change the details
        </button>
        <button type="button" className="button" onClick={onStartAgain}>
          Check another label
        </button>
      </div>
      <p className="hint">
        Rules as amended up to {formatDate(result.rulesVersion)}. This is a checking aid, not legal
        advice.
      </p>
    </div>
  );
}
