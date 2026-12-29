'use client';

import { useWaitingRouter } from '../waiting';
import { useState, type FormEvent } from 'react';
import { send } from '../account/request';
import { TextField } from '../checker/form-parts';

export function JoinForm({ token }: { token: string }) {
  const router = useWaitingRouter();
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (name.trim() === '') {
      setProblem('Type your name, so your team knows who you are.');
      return;
    }
    setIsBusy(true);
    const { status, message } = await send('POST', '/api/team/join', { token, name });
    if (status === 201) {
      router.replace('/inspections');
      router.refresh();
      return;
    }
    setIsBusy(false);
    setProblem(message);
  };

  return (
    <form className="glass stack sign-in" noValidate onSubmit={(event) => void submit(event)}>
      <TextField label="Your name" value={name} problem={problem} onChange={setName} />
      <button type="submit" className="button primary" disabled={isBusy}>
        Join the team
      </button>
    </form>
  );
}
