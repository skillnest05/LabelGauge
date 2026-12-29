'use client';

import { useWaitingRouter } from '../waiting';
import { useState } from 'react';
import { send } from './request';

/** Asks once more before deleting, because a deleted item cannot be brought back. */
export function DeleteSection({
  title,
  note,
  address,
  next,
}: {
  title: string;
  note: string;
  /** What to delete on the server. */
  address: string;
  /** The page to show after. */
  next: string;
}) {
  const router = useWaitingRouter();
  const [isAsking, setIsAsking] = useState(false);
  const [problem, setProblem] = useState<string>();

  const remove = async () => {
    const { status, message } = await send('DELETE', address);
    if (status !== 204) {
      setProblem(message);
      return;
    }
    router.replace(next);
    router.refresh();
  };

  return (
    <section className="stack section no-print" aria-labelledby="delete">
      <h2 id="delete">{title}</h2>
      <p>{note} This cannot be undone.</p>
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
