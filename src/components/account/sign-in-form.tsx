'use client';

import { useId, useState, type FormEvent } from 'react';
import { LEAST_LETTERS, PasswordField, TOO_MANY, TOO_SHORT } from './password-field';
import { RecoveryCode } from './recovery-code';
import { send } from './request';

/** Signs in or makes an account. `onDone` runs once the browser has a session. */
export function SignInForm({
  onDone,
  keepsPage = false,
}: {
  onDone: () => void;
  /** Something on this page would be lost, so links open beside it. */
  keepsPage?: boolean;
}) {
  const [isNew, setIsNew] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);
  const [code, setCode] = useState<string>();
  const id = useId();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (isNew && password.length < LEAST_LETTERS) {
      setProblem(TOO_SHORT);
      return;
    }
    setIsBusy(true);
    const { status, message } = isNew
      ? await send('POST', '/api/auth/sign-up/email', {
          name: email,
          email,
          password,
          callbackURL: '/saved',
        })
      : await send('POST', '/api/auth/sign-in/email', { email, password });
    if (status === 200 && isNew) {
      // The account exists already. Without a code now, one can be made on the page of the account.
      const { data } = await send<{ code: string }>('POST', '/api/account/recovery-code', {
        password,
      });
      if (data) setCode(data.code);
      else onDone();
    } else if (status === 200) onDone();
    else setProblem(status === 429 ? TOO_MANY : message);
    setIsBusy(false);
  };

  if (code) return <RecoveryCode code={code} onKept={onDone} />;
  return (
    <form className="stack" onSubmit={(event) => void submit(event)} noValidate>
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
      <PasswordField label="Password" value={password} onChange={setPassword} isNew={isNew} />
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
      {!isNew && (
        <p>
          <a href="/reset" {...(keepsPage && { target: '_blank', rel: 'noopener' })}>
            Forgot your password?
          </a>
        </p>
      )}
    </form>
  );
}
