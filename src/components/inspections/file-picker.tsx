'use client';

import { useEffect, useMemo, useRef } from 'react';
import styles from './inspections.module.css';

/** Photos to add as evidence, with a small picture of each. */
export function FilePicker({
  files,
  most,
  onChange,
  isDisabled,
}: {
  files: File[];
  most: number;
  onChange: (files: File[]) => void;
  isDisabled: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const addresses = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);
  useEffect(() => () => addresses.forEach((address) => URL.revokeObjectURL(address)), [addresses]);

  return (
    <div className="stack">
      {files.length > 0 && (
        <ul className={styles.photos}>
          {files.map((file, i) => (
            <li key={addresses[i]}>
              <img src={addresses[i]} alt={`Chosen photo ${i + 1}`} />
              <button
                type="button"
                className="button small"
                disabled={isDisabled}
                onClick={() => onChange(files.filter((other) => other !== file))}
              >
                Remove<span className="visually-hidden"> photo {i + 1}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={input}
        className="visually-hidden"
        type="file"
        accept="image/*"
        multiple
        tabIndex={-1}
        aria-label="Photos to add"
        onChange={(event) => {
          onChange([...files, ...(event.target.files ?? [])].slice(0, most));
          event.target.value = '';
        }}
      />
      <div className="actions">
        <button
          type="button"
          className="button small"
          disabled={isDisabled || files.length >= most}
          onClick={() => input.current?.click()}
        >
          Add photos
        </button>
        <span className="hint">Up to 6 in all, such as the shelf, the price tag or the bill.</span>
      </div>
    </div>
  );
}
