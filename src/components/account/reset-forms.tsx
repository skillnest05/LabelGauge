'use client';

import { Link } from '../link';
import { useState, type FormEvent, type ReactNode } from 'react';
import { TextField } from '../checker/form-parts';
import { LEAST_LETTERS, PasswordField, TOO_MANY, TOO_SHORT } from './password-field';
import { send } from './request';

type Answer = Awaited<ReturnType<typeof send>>;

/** A form that sends once and then says what comes next. */
function Form({
  button,
  check,
  submit,
  after,
  children,
}: {
  button: string;
  /** A problem that needs no server to find. */
  check: () => string | undefined;
  submit: () => Promise<Answer>;
  after: ReactNode;
  children: ReactNode;
}) {
  const [state, setState] = useState<'ready' | 'busy' | 'done'>('ready');
  const [problem, setProblem] = useState<string>();
  const run = async (event: FormEvent) => {
    event.preventDefault();
    const found = check();
    setProblem(found);
    if (found) return;
    setState('busy');
    const { status, message } = await submit();
    const isDone = status === 200 || status === 204;
    setState(isDone ? 'done' : 'ready');
    if (!isDone) setProblem(status === 429 ? TOO_MANY : message);
  };
  if (state === 'done') return <p role="status">{after}</p>;
  return (
    <form className="stack" onSubmit={(event) => void run(event)} noValidate>
      {children}
      <p role="alert" className="problem">
        {problem}
      </p>
      <button type="submit" className="button primary" disabled={state === 'busy'}>
        {button}
      </button>
    </form>
  );
}

const CHANGED = (
  <>
    <strong>Your password is changed.</strong> <Link href="/sign-in">Sign in</Link> with the new
    one.
  </>
);

/** After opening the link from an email. */
export function NewPasswordForm({ token }: { token: string }) {
  const [password, setPassword] = useState('');
  return (
    <Form
      button="Change my password"
      check={() => (password.length < LEAST_LETTERS ? TOO_SHORT : undefined)}
      submit={() => send('POST', '/api/auth/reset-password', { token, newPassword: password })}
      after={CHANGED}
    >
      <PasswordField label="New password" value={password} onChange={setPassword} isNew />
    </Form>
  );
}

export function RecoveryForm() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  return (
    <Form
      button="Change my password"
      check={() =>
        !email.includes('@')
          ? 'Type the email address of your account.'
          : code.trim() === ''
            ? 'Type your recovery code.'
            : password.length < LEAST_LETTERS
              ? TOO_SHORT
              : undefined
      }
      submit={() => send('POST', '/api/account/reset', { email, code, password })}
      after={
        <>{CHANGED} The code is used up, so make a new one on the page of your saved checks.</>
      }
    >
      <TextField label="Email" type="email" value={email} onChange={setEmail} />
      <TextField
        label="Recovery code"
        value={code}
        hint="The 20 letters and digits you kept when you made the account."
        onChange={setCode}
      />
      <PasswordField label="New password" value={password} onChange={setPassword} isNew />
    </Form>
  );
}

export function EmailForm() {
  const [email, setEmail] = useState('');
  return (
    <Form
      button="Send me a link"
      check={() => (email.includes('@') ? undefined : 'Type the email address of your account.')}
      submit={() =>
        send('POST', '/api/auth/request-password-reset', { email, redirectTo: '/reset' })
      }
      after="If there is an account with this address, a link is on its way. It works for one hour."
    >
      <TextField label="Email of your account" type="email" value={email} onChange={setEmail} />
    </Form>
  );
}
