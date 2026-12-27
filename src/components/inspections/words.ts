import type { HistoryEntry, InspectionOutcome, Role, Status } from '../../inspections/types';
import type { Verdict } from '../../core/rules/types';

export const STATUS_WORDS: Record<Status, string> = {
  open: 'Open',
  'notice-sent': 'Notice sent',
  resolved: 'Resolved',
  'no-action': 'No action needed',
};

export const OUTCOME_WORDS: Record<InspectionOutcome, string> = {
  fail: 'Fail',
  review: 'Needs review',
  pass: 'Pass',
  'not-checked': 'Not covered',
};

export const toneOf = (outcome: InspectionOutcome): Verdict =>
  outcome === 'not-checked' ? 'not-applicable' : outcome;

export const ROLE_WORDS: Record<Role, string> = {
  inspector: 'Inspector',
  supervisor: 'Supervisor',
};

export const ROLE_NOTES: Record<Role, string> = {
  inspector: 'Records inspections and sees their own.',
  supervisor: 'Sees every inspection, decides on cases and manages the team.',
};

/** What happened, such as "Status changed to Resolved". */
export function historyWords({ kind, status }: Pick<HistoryEntry, 'kind' | 'status'>): string {
  if (kind === 'status' && status) return `Status changed to “${STATUS_WORDS[status]}”`;
  return kind === 'recorded' ? 'Inspection recorded' : kind === 'photo' ? 'Photo added' : 'Note';
}
