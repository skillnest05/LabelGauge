'use client';

import { useWaitingRouter } from '../waiting';
import { useState, type FormEvent, type ReactNode } from 'react';
import type { AccountView } from '../../account/types';
import { formatDay } from '../dates';
import { LEAST_LETTERS, PasswordField, TOO_MANY, TOO_SHORT } from './password-field';
import { RecoveryCode } from './recovery-code';
import { send } from './request';

const wordsFor = ({ status, message }: Awaited<ReturnType<typeof send>>) =>
  status === 429 ? TOO_MANY : message;

/** A part of the account that opens to a form, which always asks for the password. */
function Fold({
  title,
  button,
  isDanger = false,
  onSubmit,
  children,
}: {
  title: string;
  button: string;
  isDanger?: boolean;
  /** Gives a problem to show, or nothing when all went well. */
  onSubmit: (password: string) => Promise<string | undefined>;
  children: ReactNode;
}) {
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (password === '') {
      setProblem('Type your password to confirm.');
      return;
    }
    setIsBusy(true);
    const found = await onSubmit(password);
    setIsBusy(false);
    setProblem(found);
    if (!found) setPassword('');
  };
  return (
    <details>
      <summary>{title}</summary>
      <form className="stack" onSubmit={(event) => void submit(event)} noValidate>
        {children}
        <PasswordField label="Your password" value={password} onChange={setPassword} />
        <p role="alert" className="problem">
          {problem}
        </p>
        <button type="submit" className={`button ${isDanger ? 'danger' : ''}`} disabled={isBusy}>
          {button}
        </button>
      </form>
    </details>
  );
}

export function AccountSection({
  account: { email, isEmailChecked, codeMadeOn },
  sendsEmail,
}: {
  account: AccountView;
  sendsEmail: boolean;
}) {
  const router = useWaitingRouter();
  const [problem, setProblem] = useState<string>();
  const [message, setMessage] = useState('');
  const [code, setCode] = useState<string>();
  const [newPassword, setNewPassword] = useState('');

  const leave = () => {
    router.replace('/sign-in');
    router.refresh();
  };
  const signOut = async () => {
    const answer = await send('POST', '/api/auth/sign-out');
    if (answer.status === 200) leave();
    else setProblem(wordsFor(answer));
  };
  const sendLink = async () => {
    const answer = await send('POST', '/api/auth/send-verification-email', {
      email,
      callbackURL: '/saved',
    });
    if (answer.status === 200) setMessage('A link is on its way to you.');
    setProblem(answer.status === 200 ? undefined : wordsFor(answer));
  };

  return (
    <section className="stack section" aria-labelledby="account">
      <h2 id="account">Your account</h2>
      <p>
        Signed in as <strong>{email}</strong>.{' '}
        {sendsEmail && (isEmailChecked ? 'This address is confirmed.' : 'It is not confirmed yet.')}
      </p>
      <p role="alert" className="problem">
        {problem}
      </p>
      <p role="status">{message}</p>
      <div className="actions">
        <button type="button" className="button" onClick={() => void signOut()}>
          Sign out
        </button>
        {sendsEmail && !isEmailChecked && (
          <button type="button" className="button" onClick={() => void sendLink()}>
            Send a link to confirm it
          </button>
        )}
      </div>
      {code ? (
        <RecoveryCode
          code={code}
          onKept={() => {
            setCode(undefined);
            router.refresh();
          }}
        />
      ) : (
        <Fold
          title="Recovery code"
          button={codeMadeOn ? 'Make a new code' : 'Make a recovery code'}
          onSubmit={async (password) => {
            const answer = await send<{ code: string }>('POST', '/api/account/recovery-code', {
              password,
            });
            setCode(answer.data?.code);
            return answer.data ? undefined : wordsFor(answer);
          }}
        >
          <p>
            {codeMadeOn
              ? `You have a code from ${formatDay(codeMadeOn)}. A new one replaces it.`
              : 'You have no code. Without one, you cannot get back in if you forget your password.'}
          </p>
        </Fold>
      )}
      <Fold
        title="Change your password"
        button="Change my password"
        onSubmit={async (currentPassword) => {
          if (newPassword.length < LEAST_LETTERS) return TOO_SHORT;
          const answer = await send('POST', '/api/auth/change-password', {
            currentPassword,
            newPassword,
            revokeOtherSessions: true,
          });
          if (answer.status !== 200) return wordsFor(answer);
          setNewPassword('');
          setMessage('Your password is changed. Other devices are signed out.');
          return undefined;
        }}
      >
        <PasswordField label="New password" value={newPassword} onChange={setNewPassword} isNew />
      </Fold>
      <Fold
        title="Delete your account"
        button="Delete my account and checks"
        isDanger
        onSubmit={async (password) => {
          const answer = await send('POST', '/api/auth/delete-user', { password });
          if (answer.status !== 200) return wordsFor(answer);
          leave();
          return undefined;
        }}
      >
        <p>This deletes every saved check and link at once. It cannot be undone.</p>
      </Fold>
    </section>
  );
}
