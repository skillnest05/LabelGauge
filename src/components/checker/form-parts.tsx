import { useId, type ReactNode } from 'react';

type Option = readonly [value: string, label: string];

export function TextField(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  problem?: string | undefined;
  type?: 'text' | 'date' | 'email' | 'tel' | 'url';
  numeric?: boolean;
  multiline?: boolean;
  rows?: number;
  max?: string;
  min?: string;
}) {
  const id = useId();
  const { label, value, onChange, hint, problem, numeric, multiline, type = 'text' } = props;
  const shared = {
    id,
    value,
    'aria-invalid': problem ? true : undefined,
    'aria-describedby': hint || problem ? `${id}-note` : undefined,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
  };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {multiline ? (
        <textarea rows={props.rows ?? 2} {...shared} />
      ) : (
        <input
          type={type}
          autoComplete="off"
          {...(numeric && { inputMode: 'decimal' as const })}
          {...(props.min && { min: props.min })}
          {...(props.max && { max: props.max })}
          {...shared}
        />
      )}
      {(problem || hint) && (
        <span id={`${id}-note`} className={problem ? 'problem' : 'hint'}>
          {problem ?? hint}
        </span>
      )}
    </div>
  );
}

export function SelectField(props: {
  label: string;
  value: string;
  options: readonly Option[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{props.label}</label>
      <select id={id} value={props.value} onChange={(event) => props.onChange(event.target.value)}>
        {props.options.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Choices(props: {
  legend: ReactNode;
  value: string;
  options: readonly Option[];
  onChange: (value: string) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="label">{props.legend}</legend>
      <div className="choices">
        {props.options.map(([value, label]) => (
          <label key={value}>
            <input
              type="radio"
              name={name}
              value={value}
              checked={props.value === value}
              onChange={() => props.onChange(value)}
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Tick(props: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="tick">
      <input
        type="checkbox"
        checked={props.checked}
        onChange={(event) => props.onChange(event.target.checked)}
      />
      <span>{props.children}</span>
    </label>
  );
}
