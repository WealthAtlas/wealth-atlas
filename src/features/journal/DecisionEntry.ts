import { AssetCategory } from '@/shared/AssetCategory';
import { Currency } from '@/shared/Currency';
import {
  isPositiveNumber,
  isUsableDate,
  validateCurrency,
  ValidationIssue,
} from '@/shared/ValidationIssue';

/**
 * One recorded investment decision, with the evidence that was in front of the
 * user when they made it.
 *
 * Recording the reasoning *with* the numbers that supported it means a later
 * look back compares a claim against what was known, not a memory of it.
 */

export type DecisionAction = 'buy' | 'sell' | 'hold';

/**
 * Whether the user went through with it. A decision they considered and
 * declined is worth keeping: it is exactly as informative as one they took, and
 * dropping it would leave a journal that only ever recorded the trades that felt
 * compelling.
 */
export type DecisionStatus = 'proposed' | 'acted' | 'declined';

/**
 * The figures that were on screen, frozen. Every field is optional because a
 * decision can be recorded before a target is set, and a missing input must read
 * as missing rather than as zero.
 *
 * Deliberately holds no `Date`. `rehydrateSnapshotDates` only walks a row's
 * top-level fields, so a Date nested in here would come back from a sync
 * snapshot or a backup as a string and quietly break every comparison. The dates
 * that belong to the decision itself — `createdAt`, `reviewedAt` — stay at the
 * top level where the rehydration can see them.
 */
export interface IDecisionEvidence {
  /** From the target allocation, at the time. */
  targetPercent?: number;
  actualPercent?: number;
  driftPercent?: number;
}

export interface IDecisionEntry {
  id: number | undefined;
  createdAt: Date;
  /** The asset category the decision is about. */
  category: string;
  action: DecisionAction;
  status: DecisionStatus;
  /** What was actually moved, in `currency`. Undefined unless acted on. */
  amount: number | undefined;
  currency: Currency;
  /** Why, in the user's own words. The part a number cannot replace. */
  rationale: string;
  evidence: IDecisionEvidence;
  /** Set when the user has looked back at this entry and written a conclusion. */
  reviewedAt: Date | undefined;
  reviewNote: string | undefined;
}

export class DecisionEntry implements IDecisionEntry {
  public readonly id: number | undefined;
  public readonly createdAt: Date;
  public readonly category: string;
  public readonly action: DecisionAction;
  public readonly status: DecisionStatus;
  public readonly amount: number | undefined;
  public readonly currency: Currency;
  public readonly rationale: string;
  public readonly evidence: IDecisionEvidence;
  public readonly reviewedAt: Date | undefined;
  public readonly reviewNote: string | undefined;

  constructor(entry: IDecisionEntry) {
    this.id = entry.id;
    this.createdAt = new Date(entry.createdAt);
    this.category = entry.category;
    this.action = entry.action;
    this.status = entry.status;
    this.amount = entry.amount;
    this.currency = entry.currency;
    this.rationale = entry.rationale.trim();
    this.evidence = { ...entry.evidence };
    this.reviewedAt = entry.reviewedAt ? new Date(entry.reviewedAt) : undefined;
    this.reviewNote = entry.reviewNote;
  }
}

const DECISION_ACTIONS = ['buy', 'sell', 'hold'];
const DECISION_STATUSES = ['proposed', 'acted', 'declined'];

/**
 * A journal entry is only worth keeping if it records *why*. An entry with an
 * empty rationale is a trade log line, and a trade log cannot be reviewed for
 * whether the thinking held up — which is the entire purpose of the journal.
 */
export function validateDecisionEntry(entry: IDecisionEntry): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!isUsableDate(entry.createdAt)) {
    issues.push({ field: 'createdAt', message: 'A valid date is required' });
  }
  if (!entry.category || typeof entry.category !== 'string') {
    issues.push({ field: 'category', message: 'A category is required' });
  } else if (!(Object.values(AssetCategory) as string[]).includes(entry.category)) {
    issues.push({ field: 'category', message: `"${entry.category}" is not an asset category` });
  }
  if (!DECISION_ACTIONS.includes(entry.action)) {
    issues.push({ field: 'action', message: 'Action must be buy, sell or hold' });
  }
  if (!DECISION_STATUSES.includes(entry.status)) {
    issues.push({ field: 'status', message: 'Status must be proposed, acted or declined' });
  }
  if (!entry.rationale || entry.rationale.trim() === '') {
    issues.push({
      field: 'rationale',
      message: 'Say why — an entry with no reasoning cannot be reviewed',
    });
  }

  validateCurrency(entry.currency, issues);

  if (entry.amount !== undefined && !isPositiveNumber(entry.amount)) {
    issues.push({ field: 'amount', message: 'Amount must be a positive number when given' });
  }
  // A trade that moved money but recorded none leaves the journal unable to say
  // how much the decision was worth being right about.
  if (entry.status === 'acted' && entry.action !== 'hold' && entry.amount === undefined) {
    issues.push({ field: 'amount', message: 'Record how much was moved' });
  }

  return issues;
}
