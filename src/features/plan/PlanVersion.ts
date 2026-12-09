import { isUsableDate, ValidationIssue } from '@/shared/ValidationIssue';

/**
 * One saved version of the investment plan: the user's whole current thinking,
 * in markdown. The newest version is the plan; the older ones are never edited,
 * so a look back reads what the plan said then, not a tidied memory of it.
 */
export interface IPlanVersion {
  id?: number;
  /** When this version was saved; an instant, not a calendar day. */
  createdAt: Date;
  /** The whole plan, markdown. */
  text: string;
  /** What changed from the version before, and why. The log line of the history. */
  note: string;
}

export class PlanVersion implements IPlanVersion {
  public readonly id: number | undefined;
  public readonly createdAt: Date;
  public readonly text: string;
  public readonly note: string;

  constructor(version: IPlanVersion) {
    this.id = version.id;
    this.createdAt = new Date(version.createdAt);
    this.text = version.text;
    this.note = version.note.trim();
  }
}

/**
 * A version needs a plan and a reason. Without the note, the history is a pile
 * of rewrites nobody can read back: it says what changed but never why.
 */
export function validatePlanVersion(version: IPlanVersion): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isUsableDate(version.createdAt)) {
    issues.push({ field: 'createdAt', message: 'A valid date is required' });
  }
  if (typeof version.text !== 'string' || version.text.trim() === '') {
    issues.push({ field: 'text', message: 'Write the plan' });
  }
  if (typeof version.note !== 'string' || version.note.trim() === '') {
    issues.push({ field: 'note', message: 'Say what changed and why' });
  }
  return issues;
}
