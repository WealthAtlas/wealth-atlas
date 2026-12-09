import { summariseIssues } from '@/shared/ValidationIssue';
import { PlanRepository } from './PlanRepository';
import { IPlanVersion, PlanVersion, validatePlanVersion } from './PlanVersion';

/**
 * The investment plan: one markdown document, saved as a new version on every
 * change. There is no edit and no delete; a rewrite is a new version.
 */
export class PlanService {
  private readonly repository = new PlanRepository();

  public async current(): Promise<PlanVersion | undefined> {
    return this.repository.getLatest();
  }

  /** Every version, newest (the current plan) first. */
  public async history(): Promise<PlanVersion[]> {
    return this.repository.getAll();
  }

  public async save(version: IPlanVersion): Promise<PlanVersion> {
    const issues = validatePlanVersion(version);
    if (issues.length > 0) throw new Error(`Plan is not valid — ${summariseIssues(issues)}`);

    const current = await this.repository.getLatest();
    if (isSameText(current?.text, version.text)) {
      throw new Error('The plan is unchanged — there is nothing to save');
    }
    // shortcut: every version is stored whole and synced; prune or store diffs if the snapshot nears its 400 KB limit.
    return this.repository.add({
      createdAt: version.createdAt,
      text: version.text,
      note: version.note,
    });
  }
}

/** Whitespace at the ends is not a change worth a version. */
export function isSameText(a: string | undefined, b: string): boolean {
  return a !== undefined && a.trim() === b.trim();
}
