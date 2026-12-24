'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { send } from './request';

export function AccountSection() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<string>();

  const leave = () => {
    router.replace('/sign-in');
    router.refresh();
  };
  const signOut = async () => {
    const { status, message } = await send('POST', '/api/auth/sign-out');
    if (status === 200) leave();
    else setProblem(message);
  };
  const deleteAccount = async (event: FormEvent) => {
    event.preventDefault();
    if (password === '') {
      setProblem('Type your password to confirm.');
      return;
    }
    const { status, message } = await send('POST', '/api/auth/delete-user', { password });
    if (status === 200) leave();
    else setProblem(message);
  };

  return (
    <section className="stack section" aria-labelledby="account">
      <h2 id="account">Your account</h2>
      <p role="alert" className="problem">
        {problem}
      </p>
      <button type="button" className="button" onClick={() => void signOut()}>
        Sign out
      </button>
      <details>
        <summary>Delete your account</summary>
        <form className="stack" onSubmit={(event) => void deleteAccount(event)}>
          <p>This deletes every saved check and link at once. It cannot be undone.</p>
          <div className="field">
            <label htmlFor="delete-password">Your password</label>
            <input
              id="delete-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          <button type="submit" className="button danger">
            Delete my account and checks
          </button>
        </form>
      </details>
    </section>
  );
}
