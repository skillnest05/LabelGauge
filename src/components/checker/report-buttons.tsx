'use client';

import { useState } from 'react';
import type { CheckResult, LabelFacts } from '../../core/rules';
import type { Block } from '../../reports/blocks';
import type { ReportFonts } from '../../reports/pdf';
import { saveFile } from '../save-file';
import { whileWaiting } from '../waiting';

interface Check {
  name: string;
  result: CheckResult;
  facts: LabelFacts;
}

export function PrintButton() {
  return (
    <button type="button" className="button" onClick={() => window.print()}>
      Print
    </button>
  );
}

/** Makes a file on this device and saves it. */
function FileButton({ children, make }: { children: string; make: () => Promise<void> }) {
  const [state, setState] = useState<'ready' | 'busy' | 'failed'>('ready');
  const download = async () => {
    setState('busy');
    try {
      await whileWaiting(make());
      setState('ready');
    } catch {
      setState('failed');
    }
  };
  return (
    <>
      <button
        type="button"
        className="button"
        disabled={state === 'busy'}
        onClick={() => void download()}
      >
        {children}
      </button>
      {state === 'failed' && (
        <span role="alert" className="problem">
          The file could not be made. Check your internet and try again.
        </span>
      )}
    </>
  );
}

async function fetched(address: string): Promise<Uint8Array> {
  const response = await fetch(address);
  if (!response.ok) throw new Error(`${address} gave ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

async function reportFonts(): Promise<ReportFonts> {
  const both = async (script: string) => {
    const [regular, bold] = await Promise.all([
      fetched(`/report-fonts/${script}-400.woff`),
      fetched(`/report-fonts/${script}-700.woff`),
    ]);
    return { regular, bold };
  };
  const [latin, hindi] = await Promise.all([both('latin'), both('devanagari')]);
  return { latin, hindi };
}

async function savePdf(name: string, title: string, blocks: Block[]) {
  const [{ pdfFile, PDF_TYPE }, { fileNameFor }, fonts] = await Promise.all([
    import('../../reports/pdf'),
    import('../../reports/file-name'),
    reportFonts(),
  ]);
  const file = await pdfFile(title, blocks, fonts);
  saveFile(new Blob([file], { type: PDF_TYPE }), fileNameFor(name, 'pdf'));
}

/** The downloads of a check. */
export function CheckDownloads({ name, result, facts }: Check) {
  return (
    <>
      <FileButton
        make={async () => {
          const { checkBlocks } = await import('../../reports/check-report');
          await savePdf(name, name, checkBlocks(name, result, facts));
        }}
      >
        Download PDF
      </FileButton>
      <FileButton
        make={async () => {
          const report = await import('../../reports/check-report');
          const file = report.checkDocument(name, result, facts);
          saveFile(new Blob([file], { type: report.WORD_TYPE }), report.fileNameFor(name, 'docx'));
        }}
      >
        Download for Word
      </FileButton>
    </>
  );
}

/** Makes a PDF of a report that the server wrote. Its photos are addresses, fetched when needed. */
export function ReportPdfButton({
  name,
  title,
  blocks,
}: {
  name: string;
  title: string;
  blocks: Block<string>[];
}) {
  return (
    <FileButton
      make={async () => {
        const complete = await Promise.all(
          blocks.map(async (block): Promise<Block> =>
            block.is === 'photo' ? { ...block, data: await fetched(block.data) } : block,
          ),
        );
        await savePdf(name, title, complete);
      }}
    >
      Download PDF
    </FileButton>
  );
}
