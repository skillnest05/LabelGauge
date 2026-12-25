'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { LabelFacts } from '../../core/rules';
import { TextField } from '../checker/form-parts';
import { send } from './request';
import { SignInForm } from './sign-in-form';

type State = { is: 'ready' | 'saving' | 'signed-out' } | { is: 'saved'; id: string };

/** Saves the confirmed details and the result. The artwork stays in the browser. */
export function SaveSection({
  facts,
  packedOn,
  suggestedName,
}: {
  facts: LabelFacts;
  packedOn: string;
  suggestedName: string;
}) {
  const [name, setName] = useState(suggestedName.slice(0, 120));
  const [state, setState] = useState<State>({ is: 'ready' });
  const [problem, setProblem] = useState<string>();

  const save = async () => {
    if (name.trim() === '') {
      setProblem('Give this check a name.');
      return;
    }
    setProblem(undefined);
    setState({ is: 'saving' });
    const answer = await send<{ id: string }>('POST', '/api/checks', { name, packedOn, facts });
    if (answer.data) setState({ is: 'saved', id: answer.data.id });
    else if (answer.status === 401) setState({ is: 'signed-out' });
    else {
      setState({ is: 'ready' });
      setProblem(answer.message);
    }
  };

  return (
    <section className="stack section no-print" aria-labelledby="save-check">
      <h2 id="save-check">Save this check</h2>
      {state.is === 'saved' ? (
        <p role="status">
          <strong>Saved.</strong> <Link href={`/saved/${state.id}`}>Open the saved check</Link> to
          share it.
        </p>
      ) : state.is === 'signed-out' ? (
        <>
          <p>Sign in or create an account. Your check is still here and will be saved after.</p>
          <SignInForm onDone={() => void save()} />
        </>
      ) : (
        <>
          <p>
            We keep the details you confirmed, the other text on the label and the result. The
            artwork or photos are not sent.
          </p>
          <TextField
            label="Name for this check"
            value={name}
            problem={problem}
            onChange={(value) => {
              setName(value);
              setProblem(undefined);
            }}
          />
          <button
            type="button"
            className="button"
            disabled={state.is === 'saving'}
            onClick={() => void save()}
          >
            {state.is === 'saving' ? 'Saving' : 'Save the check'}
          </button>
        </>
      )}
    </section>
  );
}
