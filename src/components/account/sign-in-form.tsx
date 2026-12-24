'use client';

import { useId, useState, type FormEvent } from 'react';
import { send } from './request';

/** Signs in or makes an account. `onDone` runs once the browser has a session. */
export function SignInForm({ onDone }: { onDone: () => void }) {
  const [isNew, setIsNew] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);
  const id = useId();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (isNew && password.length < 10) {
      setProblem('Use a password of at least 10 characters.');
      return;
    }
    setIsBusy(true);
    const { status, message } = isNew
      ? await send('POST', '/api/auth/sign-up/email', { name: email, email, password })
      : await send('POST', '/api/auth/sign-in/email', { email, password });
    setIsBusy(false);
    if (status === 200) onDone();
    else if (status === 429) setProblem('Too many tries. Wait a minute, then try again.');
    else setProblem(message);
  };

  return (
    <form className="stack sign-in" onSubmit={(event) => void submit(event)} noValidate>
      <div className="field">
        <label htmlFor={`${id}-email`}>Email</label>
        <input
          id={`${id}-email`}
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor={`${id}-password`}>Password</label>
        <input
          id={`${id}-password`}
          type="password"
          name="password"
          autoComplete={isNew ? 'new-password' : 'current-password'}
          required
          aria-describedby={isNew ? `${id}-note` : undefined}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {isNew && (
          <span id={`${id}-note`} className="hint">
            At least 10 characters. Keep it safe, because we cannot send a new one yet.
          </span>
        )}
      </div>
      <p role="alert" className="problem">
        {problem}
      </p>
      <div className="actions">
        <button type="submit" className="button primary" disabled={isBusy}>
          {isNew ? 'Create account' : 'Sign in'}
        </button>
        <button
          type="button"
          className="button"
          onClick={() => {
            setIsNew(!isNew);
            setProblem(undefined);
          }}
        >
          {isNew ? 'I have an account' : 'I am new here'}
        </button>
      </div>
    </form>
  );
}
