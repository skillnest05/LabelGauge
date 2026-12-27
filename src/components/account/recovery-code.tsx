'use client';

import { useState } from 'react';

/** Shows a new recovery code, which the server cannot show again. */
export function RecoveryCode({ code, onKept }: { code: string; onKept: () => void }) {
  const [isCopied, setIsCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setIsCopied(true);
    } catch {
      // The code can still be selected or written down.
    }
  };
  return (
    <div className="stack">
      <p role="status">
        <strong>Keep this recovery code.</strong> With it you can choose a new password if you
        forget yours. We cannot show it again.
      </p>
      <p className="code">{code}</p>
      <div className="actions">
        <button type="button" className="button primary" onClick={onKept}>
          I have kept it
        </button>
        <button type="button" className="button" onClick={() => void copy()}>
          {isCopied ? 'Copied' : 'Copy the code'}
        </button>
      </div>
    </div>
  );
}
