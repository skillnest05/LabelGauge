'use client';

import { useState } from 'react';
import type { CheckResult, LabelFacts } from '../../core/rules';
import { saveFile } from '../save-file';

export function PrintButton() {
  return (
    <button type="button" className="button" onClick={() => window.print()}>
      Print or save as PDF
    </button>
  );
}

/** Makes a Word file of a check. It is made on this device. */
export function WordButton(check: { name: string; result: CheckResult; facts: LabelFacts }) {
  const [problem, setProblem] = useState('');
  const download = async () => {
    try {
      const { checkDocument, fileNameFor, WORD_TYPE } = await import('../../reports/check-report');
      const { name, result, facts } = check;
      saveFile(
        new Blob([checkDocument(name, result, facts)], { type: WORD_TYPE }),
        fileNameFor(name, 'docx'),
      );
      setProblem('');
    } catch {
      setProblem('The file could not be made. Check your internet and try again.');
    }
  };
  return (
    <>
      <button type="button" className="button" onClick={() => void download()}>
        Download for Word
      </button>
      {problem && (
        <span role="alert" className="problem">
          {problem}
        </span>
      )}
    </>
  );
}
