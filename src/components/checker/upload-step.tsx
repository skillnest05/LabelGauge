'use client';

import { useRef, useState, type DragEvent } from 'react';
import type { LoadedLabel } from '../../pdf/load';
import styles from './checker.module.css';
import { ListingPicker, PackPhotos } from './photo-picker';
import { ARTWORK_PROBLEMS } from './wording';

export function UploadStep({
  onLoaded,
}: {
  onLoaded: (label: LoadedLabel, fileName: string) => void;
}) {
  const [status, setStatus] = useState<'ready' | 'reading'>('ready');
  const [problem, setProblem] = useState('');
  const [isOver, setIsOver] = useState(false);
  const [isReadingPhotos, setIsReadingPhotos] = useState(false);
  const isBusy = status === 'reading' || isReadingPhotos;
  const input = useRef<HTMLInputElement>(null);

  const read = async (getData: () => Promise<ArrayBuffer>, name: string, size = 0) => {
    setProblem('');
    setStatus('reading');
    try {
      const { ArtworkError, loadLabel, MAX_BYTES } = await import('../../pdf/load');
      if (size > MAX_BYTES) throw new ArtworkError('too-large');
      onLoaded(await loadLabel(new Uint8Array(await getData())), name);
    } catch (error) {
      const code = (error as { code?: keyof typeof ARTWORK_PROBLEMS }).code;
      setProblem((code && ARTWORK_PROBLEMS[code]) ?? ARTWORK_PROBLEMS.damaged);
      setStatus('ready');
    }
  };
  const readFile = (file: File | undefined) => {
    if (file) void read(() => file.arrayBuffer(), file.name, file.size);
  };
  const drop = (event: DragEvent) => {
    event.preventDefault();
    setIsOver(false);
    if (!isBusy) readFile(event.dataTransfer.files[0]);
  };

  const pickers = { isDisabled: isBusy, onBusy: setIsReadingPhotos, onLoaded };
  return (
    <div className={styles.upload}>
      <div className="stack">
        <h1 tabIndex={-1}>What do you want to check?</h1>
        <PackPhotos {...pickers} />
        <div
          className={`glass ${styles.drop}`}
          data-over={isOver}
          onDragOver={(event) => {
            event.preventDefault();
            setIsOver(true);
          }}
          onDragLeave={() => setIsOver(false)}
          onDrop={drop}
        >
          <h2>
            {status === 'reading' ? 'Reading and measuring…' : 'Not printed yet? Drop the PDF here'}
          </h2>
          <input
            ref={input}
            id="artwork-file"
            className="visually-hidden"
            type="file"
            accept="application/pdf,.pdf"
            tabIndex={-1}
            aria-label="Artwork PDF"
            onChange={(event) => {
              readFile(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          <div className="actions">
            <button
              type="button"
              className="button"
              disabled={isBusy}
              onClick={() => input.current?.click()}
            >
              Choose a PDF
            </button>
            <button
              type="button"
              className="button"
              disabled={isBusy}
              onClick={() =>
                void read(
                  async () => (await fetch('/sample-label.pdf')).arrayBuffer(),
                  'sample-label.pdf',
                )
              }
            >
              Try the sample label
            </button>
          </div>
          <p>Up to 25 MB and 10 pages, exported at the real printed size.</p>
        </div>
        <p role="status" className="visually-hidden">
          {status === 'reading' ? 'Reading and measuring your artwork' : ''}
        </p>
        {problem && (
          <p role="alert" className={styles.alert}>
            {problem}
          </p>
        )}
        <ListingPicker {...pickers} />
        <p className="label">
          Files and photos are read in this browser. Artwork is never uploaded, and photos only when
          you choose to keep them with an inspection.
        </p>
      </div>
      <aside className={`stack ${styles.scope}`}>
        <h2>What it checks</h2>
        <p>
          The Legal Metrology (Packaged Commodities) Rules, 2011: the details a retail pack must
          show, where and how large they are printed, and the unit price.
        </p>
        <h2>What it leaves out</h2>
        <ul className={styles.bullets}>
          <li>FSSAI food labelling rules</li>
          <li>Medicines, medical devices and alcohol</li>
          <li>Wholesale packs and loose garments</li>
          <li>Whether the pack really holds the quantity it states</li>
        </ul>
      </aside>
    </div>
  );
}
