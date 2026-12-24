'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { send } from './request';

/** Asks once more before deleting, because a deleted check cannot be brought back. */
export function DeleteCheck({ checkId }: { checkId: string }) {
  const router = useRouter();
  const [isAsking, setIsAsking] = useState(false);
  const [problem, setProblem] = useState<string>();

  const remove = async () => {
    const { status, message } = await send('DELETE', `/api/checks/${checkId}`);
    if (status !== 204) {
      setProblem(message);
      return;
    }
    router.replace('/saved');
    router.refresh();
  };

  return (
    <section className="stack section no-print" aria-labelledby="delete">
      <h2 id="delete">Delete this check</h2>
      <p>Its links stop working too. This cannot be undone.</p>
      <p role="alert" className="problem">
        {problem}
      </p>
      {isAsking ? (
        <div className="actions">
          <button type="button" className="button danger" onClick={() => void remove()}>
            Yes, delete it
          </button>
          <button type="button" className="button" onClick={() => setIsAsking(false)}>
            Keep it
          </button>
        </div>
      ) : (
        <button type="button" className="button" onClick={() => setIsAsking(true)}>
          Delete
        </button>
      )}
    </section>
  );
}
