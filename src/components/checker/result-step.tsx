'use client';

import {
  minimumLetterHeightMm,
  panelAreaMm2,
  type CheckResult,
  type LabelFacts,
} from '../../core/rules';
import type { LoadedLabel } from '../../pdf/load';
import { SaveSection } from '../account/save-section';
import { formatDate } from '../dates';
import type { Highlight } from './artwork-view';
import styles from './checker.module.css';
import { PanelSection } from './panel-section';
import { Report } from './report';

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
  const productName = commonName.state === 'present' ? commonName.value.text : '';
  return (
    <div className={`stack ${styles.form}`}>
      <Report
        result={result}
        requiredMm={minimumLetterHeightMm(panelAreaMm2(facts.panel), facts.panel.marking)}
        pages={label.pages}
        active={active}
        onShow={onShow}
        actions={
          <div className="actions no-print">
            {result.status === 'checked' && (
              <a className="button primary" href="#corrected-panel">
                Get a corrected panel
              </a>
            )}
            <a className="button" href="#save-check">
              Save this check
            </a>
            <button type="button" className="button" onClick={() => window.print()}>
              Print or save the report
            </button>
          </div>
        }
      >
        {fileName}, checked against the rules for packs made on {formatDate(result.packedOn)}.
      </Report>

      {result.status === 'checked' && (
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
        suggestedName={productName || fileName.replace(/\.pdf$/i, '')}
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
