import Form from 'next/form';
import { RULES } from '../../core/rules';
import { OUTCOMES, STATUSES } from '../../inspections/types';
import { FormStatus } from '../form-status';
import { PageLink } from '../page-link';
import { BarcodeButton } from './barcode-button';
import styles from './inspections.module.css';
import { OUTCOME_WORDS, STATUS_WORDS } from './words';

export type Asked = Record<string, string | undefined>;

/** The filters as they were asked for, to show them again and to pass them on. */
export function askedFrom(params: Record<string, string | string[] | undefined>): Asked {
  const one = (name: string) => {
    const value = params[name];
    return typeof value === 'string' && value !== '' ? value.slice(0, 200) : undefined;
  };
  return Object.fromEntries(
    ['q', 'result', 'rule', 'status', 'by', 'from', 'to'].map((name) => [name, one(name)]),
  );
}

export function addressOf(path: string, asked: Asked, more: Asked = {}): string {
  const given = Object.entries({ ...asked, ...more }).filter(
    (entry): entry is [string, string] => entry[1] !== undefined,
  );
  return given.length === 0 ? path : `${path}?${new URLSearchParams(given)}`;
}

/** Search and filters. A plain form, so it also works before the page has finished loading. */
export function FilterForm({
  path,
  asked,
  people,
}: {
  path: string;
  asked: Asked;
  /** Only supervisors see the work of others. */
  people: { id: string; name: string }[];
}) {
  const select = (name: string, label: string, any: string, options: [string, string][]) => (
    <div className="field">
      <label htmlFor={`filter-${name}`}>{label}</label>
      <select id={`filter-${name}`} name={name} defaultValue={asked[name] ?? ''}>
        <option value="">{any}</option>
        {options.map(([value, words]) => (
          <option key={value} value={value}>
            {words}
          </option>
        ))}
      </select>
    </div>
  );
  const day = (name: string, label: string) => (
    <div className="field">
      <label htmlFor={`filter-${name}`}>{label}</label>
      <input id={`filter-${name}`} name={name} type="date" defaultValue={asked[name] ?? ''} />
    </div>
  );
  const isFiltered = Object.values(asked).some((value) => value !== undefined);
  return (
    // A new key shows the filters of the new address, also after going back.
    <Form
      key={JSON.stringify(asked)}
      action={path}
      role="search"
      className={`glass no-print ${styles.filters}`}
    >
      <div className={`field ${styles.search}`}>
        <label htmlFor="filter-q">Product, barcode, maker, shop or place</label>
        <input id="filter-q" name="q" type="search" maxLength={200} defaultValue={asked.q ?? ''} />
        <BarcodeButton inputId="filter-q" />
      </div>
      {select(
        'result',
        'Result',
        'Any result',
        OUTCOMES.map((outcome) => [outcome, OUTCOME_WORDS[outcome]]),
      )}
      {select(
        'rule',
        'Failed on',
        'Any check',
        RULES.map(({ id, title }) => [id, title]),
      )}
      {select(
        'status',
        'Case',
        'Any case',
        STATUSES.map((status) => [status, STATUS_WORDS[status]]),
      )}
      {people.length > 1 &&
        select(
          'by',
          'Inspector',
          'Anyone',
          people.map(({ id, name }) => [id, name]),
        )}
      {day('from', 'From')}
      {day('to', 'To')}
      <div className="actions">
        <FormStatus />
        <button type="submit" className="button small">
          Show
        </button>
        {isFiltered && <PageLink href={path}>Clear</PageLink>}
      </div>
    </Form>
  );
}
