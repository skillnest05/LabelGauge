'use client';

import { useState, type FormEvent } from 'react';
import { send } from '../account/request';
import { TextField } from '../checker/form-parts';

/** Starts a team. Whoever starts it becomes its supervisor. */
export function TeamForm({ onDone }: { onDone: () => void }) {
  const [team, setTeam] = useState('');
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (team.trim() === '' || name.trim() === '') {
      setProblem('Give the team a name, and your own name.');
      return;
    }
    setIsBusy(true);
    const { status, message } = await send('POST', '/api/team', { team, name });
    setIsBusy(false);
    if (status === 201) onDone();
    else setProblem(message);
  };

  return (
    <form className="stack" noValidate onSubmit={(event) => void submit(event)}>
      <div className="grid-2">
        <TextField label="Name of the team or office" value={team} onChange={setTeam} />
        <TextField
          label="Your name"
          value={name}
          hint="Your team sees it next to what you record."
          onChange={setName}
        />
      </div>
      <p role="alert" className="problem">
        {problem}
      </p>
      <button type="submit" className="button primary" disabled={isBusy}>
        Create the team
      </button>
    </form>
  );
}
