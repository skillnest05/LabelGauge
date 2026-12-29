'use client';

import { useWaitingRouter } from '../waiting';
import { useState } from 'react';
import type { Role } from '../../inspections/types';
import { send } from '../account/request';
import { Choices } from '../checker/form-parts';
import { formatDay } from '../dates';
import { ROLE_NOTES, ROLE_WORDS } from './words';

interface Person {
  id: string;
  name: string;
  role: Role;
}

/** Everyone in the team. Supervisors can change roles and remove people. */
export function PeopleSection({
  people,
  ownId,
  isSupervisor,
}: {
  people: Person[];
  ownId: string;
  isSupervisor: boolean;
}) {
  const router = useWaitingRouter();
  const [problem, setProblem] = useState<string>();
  const [asking, setAsking] = useState<string>();
  const isAlone = people.length === 1;

  const act = async (method: 'POST' | 'DELETE', id: string, body?: object) => {
    const { status, message } = await send(method, `/api/team/members/${id}`, body);
    setProblem(status === 204 ? undefined : message);
    setAsking(undefined);
    router.refresh();
  };

  return (
    <section className="stack section" aria-labelledby="people">
      <h2 id="people">People</h2>
      <ul className="rows">
        {people.map(({ id, name, role }) => {
          const isOwn = id === ownId;
          const other: Role = role === 'supervisor' ? 'inspector' : 'supervisor';
          return (
            <li key={id}>
              <span className="grow">
                <strong>
                  {name}
                  {isOwn && ' (you)'}
                </strong>
                <span className="hint">{ROLE_WORDS[role]}</span>
              </span>
              {asking === id ? (
                <>
                  <span className="problem">
                    {isOwn && isAlone
                      ? 'This deletes the team, its inspections and photos.'
                      : isOwn
                        ? 'You will no longer see these inspections.'
                        : 'Their inspections stay in the team.'}
                  </span>
                  <button
                    type="button"
                    className="button small danger"
                    onClick={() => void act('DELETE', id)}
                  >
                    {isOwn ? (isAlone ? 'Yes, delete the team' : 'Yes, leave') : 'Yes, remove'}
                  </button>
                  <button
                    type="button"
                    className="button small"
                    onClick={() => setAsking(undefined)}
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  {isSupervisor && !isOwn && (
                    <button
                      type="button"
                      className="button small"
                      onClick={() => void act('POST', id, { role: other })}
                    >
                      Make {ROLE_WORDS[other].toLowerCase()}
                      <span className="visually-hidden">: {name}</span>
                    </button>
                  )}
                  {(isSupervisor || isOwn) && (
                    <button type="button" className="button small" onClick={() => setAsking(id)}>
                      {isOwn ? (isAlone ? 'Delete the team' : 'Leave the team') : 'Remove'}
                      {!isOwn && <span className="visually-hidden"> {name}</span>}
                    </button>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
      <p role="alert" className="problem">
        {problem}
      </p>
    </section>
  );
}

/** Makes links that let one person join. */
export function InviteSection({
  invites,
}: {
  invites: { id: string; role: Role; expiresAt: string }[];
}) {
  const router = useWaitingRouter();
  const [role, setRole] = useState<Role>('inspector');
  const [made, setMade] = useState<{ id: string; address: string }>();
  const [isCopied, setIsCopied] = useState(false);
  const [problem, setProblem] = useState<string>();

  const create = async () => {
    const { data, message } = await send<{ id: string; token: string }>(
      'POST',
      '/api/team/invites',
      { role },
    );
    setProblem(message);
    setIsCopied(false);
    if (!data) return;
    setMade({ id: data.id, address: `${window.location.origin}/join/${data.token}` });
    router.refresh();
  };
  const cancel = async (id: string) => {
    const { message } = await send('DELETE', `/api/team/invites/${id}`);
    setProblem(message);
    if (made?.id === id) setMade(undefined);
    router.refresh();
  };

  return (
    <section className="stack section" aria-labelledby="invite">
      <h2 id="invite">Invite someone</h2>
      <p>Send them a link. It works once, for 7 days. We do not send emails for you.</p>
      <Choices
        legend="Their role"
        value={role}
        options={[
          ['inspector', ROLE_WORDS.inspector],
          ['supervisor', ROLE_WORDS.supervisor],
        ]}
        onChange={(value) => setRole(value as Role)}
      />
      <p className="hint">{ROLE_NOTES[role]}</p>
      <button type="button" className="button" onClick={() => void create()}>
        Create an invite link
      </button>
      {made && (
        <div className="field">
          <label htmlFor="invite-link">
            Invite link. Copy it now, because it is shown only once.
          </label>
          <div className="copy">
            <input
              id="invite-link"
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
      {invites.length > 0 && (
        <ul className="rows" aria-label="Invites that were not used yet">
          {invites.map((invite) => (
            <li key={invite.id}>
              <span>
                {ROLE_WORDS[invite.role]}, works until {formatDay(invite.expiresAt)}
              </span>
              <button type="button" className="button small" onClick={() => void cancel(invite.id)}>
                Cancel invite
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
