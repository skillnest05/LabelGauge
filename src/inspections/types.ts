import type { CheckResult, LabelFacts, RuleId, Source } from '../core/rules/types';

/** Inspectors work with what they recorded. Supervisors see the whole team and decide on cases. */
export const ROLES = ['inspector', 'supervisor'] as const;
export type Role = (typeof ROLES)[number];

export const STATUSES = ['open', 'notice-sent', 'resolved', 'no-action'] as const;
export type Status = (typeof STATUSES)[number];

/** `not-checked` when the rules do not cover the product. */
export const OUTCOMES = ['fail', 'review', 'pass', 'not-checked'] as const;
export type InspectionOutcome = (typeof OUTCOMES)[number];

/** Something that happened to an inspection. Entries are only ever added. */
export interface HistoryEntry {
  at: Date;
  /** `null` once this person has deleted their account. */
  byId: string | null;
  by: string;
  kind: 'recorded' | 'note' | 'status' | 'photo';
  text: string;
  /** What a supervisor changed the status to. */
  status?: Status;
}

export interface PhotoInfo {
  id: string;
  bytes: number;
}

export interface Inspection {
  id: string;
  teamId: string;
  inspectorId: string | null;
  inspectorName: string;
  createdAt: Date;
  product: string;
  /** The maker, packer, importer or brand that answers for the label. */
  maker: string;
  /** The number under the barcode, which is the same on every pack of the product. */
  barcode?: string;
  /** The shop, market or website where the product was found. */
  shop: string;
  place: string;
  source: Source;
  facts: LabelFacts;
  result: CheckResult;
  outcome: InspectionOutcome;
  /** The rules that failed, each once. */
  failed: RuleId[];
  status: Status;
  photos: PhotoInfo[];
  history: HistoryEntry[];
  /** What a search looks through. */
  search: string;
}

/** One row of a list. */
export type InspectionRow = Omit<
  Inspection,
  'facts' | 'result' | 'history' | 'search' | 'teamId' | 'photos'
>;

export const outcomeOf = (result: CheckResult): InspectionOutcome =>
  result.status === 'checked' ? result.verdict : 'not-checked';

export function failedRules(result: CheckResult): RuleId[] {
  const findings = result.status === 'checked' ? result.findings : [];
  const failed = findings.filter(({ verdict }) => verdict === 'fail');
  return [...new Set(failed.map(({ ruleId }) => ruleId))];
}

/** A failed or doubtful product stays open until a supervisor decides. */
export const firstStatus = (outcome: InspectionOutcome): Status =>
  outcome === 'fail' || outcome === 'review' ? 'open' : 'no-action';

/** The company that answers for the label, when its details were confirmed. */
export function makerOf({ product, fields }: LabelFacts): string {
  const field = product.imported ? fields.importer : fields.maker;
  return field.state === 'present' ? field.value.name.trim() : '';
}
