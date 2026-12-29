'use client';

import { useWaitingRouter } from '../waiting';
import { useState } from 'react';
import { formatDay } from '../dates';
import { send } from './request';

interface Link {
  id: string;
  createdAt: string;
  expiresAt: string;
}

export function ShareSection({ checkId, links }: { checkId: string; links: Link[] }) {
  const router = useWaitingRouter();
  const [made, setMade] = useState<{ id: string; address: string }>();
  const [isCopied, setIsCopied] = useState(false);
  const [problem, setProblem] = useState<string>();

  const create = async () => {
    const { data, message } = await send<Link & { token: string }>(
      'POST',
      `/api/checks/${checkId}/share`,
    );
    setProblem(message);
    setIsCopied(false);
    if (!data) return;
    setMade({ id: data.id, address: `${window.location.origin}/r/${data.token}` });
    router.refresh();
  };
  const turnOff = async (id: string) => {
    const { message } = await send('DELETE', `/api/share/${id}`);
    setProblem(message);
    if (made?.id === id) setMade(undefined);
    router.refresh();
  };

  return (
    <section className="stack section no-print" aria-labelledby="share">
      <h2 id="share">Share the report</h2>
      <p>
        Anyone with the link can read the result for 30 days. They cannot see your email, the
        artwork or the contact details.
      </p>
      {made && (
        <div className="field">
          <label htmlFor="new-link">New link. Copy it now, because it is shown only once.</label>
          <div className="copy">
            <input
              id="new-link"
              readOnly
              value={made.address}
              onFocus={(event) => event.target.select()}
            />
            <button
              type="button"
              className="button"
              onClick={() =>
                void navigator.clipboard.writeText(made.address).then(
                  () => setIsCopied(true),
                  () => setProblem('Copying did not work. Select the link and copy it yourself.'),
                )
              }
            >
              {isCopied ? 'Copied' : 'Copy link'}
            </button>
          </div>
        </div>
      )}
      <p role="alert" className="problem">
        {problem}
      </p>
      <button type="button" className="button" onClick={() => void create()}>
        Create a link
      </button>
      {links.length > 0 && (
        <ul className="rows" aria-label="Links that work now">
          {links.map((link) => (
            <li key={link.id}>
              <span>
                Made on {formatDay(link.createdAt)}, works until {formatDay(link.expiresAt)}
              </span>
              <button type="button" className="button small" onClick={() => void turnOff(link.id)}>
                Turn off
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
