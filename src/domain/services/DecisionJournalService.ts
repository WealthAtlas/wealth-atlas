import { DecisionRepository } from '@/data/repositories/journal/DecisionRepository';
import {
  DecisionEntry,
  IDecisionEntry,
  IDecisionEvidence,
} from '../entities/journal/DecisionEntry';
import { validateDecisionEntry } from '../validation/EntityValidators';
import { summariseIssues } from '../validation/ValidationIssue';

/** The decision journal: record a decision with the evidence behind it. */
export class DecisionJournalService {
  private readonly repository = new DecisionRepository();

  public async list(): Promise<DecisionEntry[]> {
    return this.repository.getAll();
  }

  /**
   * Records a decision. Rejected rather than corrected on invalid input: an
   * entry with no reasoning is the one thing a journal cannot be reviewed from.
   */
  public async record(entry: IDecisionEntry): Promise<DecisionEntry> {
    const issues = validateDecisionEntry(entry);
    if (issues.length > 0) {
      throw new Error(`Decision is not valid — ${summariseIssues(issues)}`);
    }
    return this.repository.save(entry);
  }

  public async delete(id: number): Promise<void> {
    await this.repository.delete(id);
  }

  /** The figures on screen when a decision is recorded. */
  public static evidenceFrom(options: IDecisionEvidence): IDecisionEvidence {
    // Undefined fields are dropped rather than stored, so a journal entry never
    // implies it recorded a figure that was not on screen.
    return Object.fromEntries(
      Object.entries(options).filter(([, value]) => value !== undefined)
    ) as IDecisionEvidence;
  }
}
