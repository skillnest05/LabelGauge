'use client';

import { useId } from 'react';
import { PASSWORD_LENGTH } from '../../account/types';

export const LEAST_LETTERS = PASSWORD_LENGTH.least;
export const TOO_SHORT = `Use a password of at least ${LEAST_LETTERS} characters.`;
export const TOO_MANY = 'Too many tries. Wait a minute, then try again.';

export function PasswordField({
  label,
  value,
  onChange,
  isNew = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** A password that is chosen now, not one that exists. */
  isNew?: boolean;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="password"
        name={isNew ? 'new-password' : 'password'}
        autoComplete={isNew ? 'new-password' : 'current-password'}
        required
        aria-describedby={isNew ? `${id}-note` : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {isNew && (
        <span id={`${id}-note`} className="hint">
          At least {LEAST_LETTERS} characters.
        </span>
      )}
    </div>
  );
}
