'use client';

import { useRef, useState } from 'react';
import { scanBarcode } from './barcode-scan';

/** Takes a photo of a barcode and gives its number to the search box beside it. */
export function BarcodeButton({ inputId }: { inputId: string }) {
  const picker = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<'ready' | 'reading' | 'not-found'>('ready');
  const read = async (photo: File | undefined) => {
    if (!photo) return;
    setState('reading');
    const barcode = await scanBarcode([photo]);
    setState(barcode ? 'ready' : 'not-found');
    const search = document.getElementById(inputId) as HTMLInputElement | null;
    if (!barcode || !search) return;
    search.value = barcode;
    search.form?.requestSubmit();
  };
  return (
    <>
      <input
        ref={picker}
        className="visually-hidden"
        type="file"
        accept="image/*"
        capture="environment"
        tabIndex={-1}
        aria-label="Photo of a barcode"
        onChange={(event) => {
          void read(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <button
        type="button"
        className="button small"
        disabled={state === 'reading'}
        onClick={() => picker.current?.click()}
      >
        {state === 'reading' ? 'Reading the barcode' : 'Scan a barcode'}
      </button>
      <span role="status" className={state === 'not-found' ? 'problem' : 'visually-hidden'}>
        {state === 'not-found' &&
          'No barcode found. Fill the photo with the bars, or type the number.'}
      </span>
    </>
  );
}
