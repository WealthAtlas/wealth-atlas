import { IInsight, InsightSubject, validateInsight } from '@/shared/Insight';
import { summariseIssues } from '@/shared/ValidationIssue';
import { InsightRepository } from './InsightRepository';

/** What Claude found, kept beside the item it is about (`docs/insights.md`). */
export class InsightService {
  private readonly repository = new InsightRepository();

  /** Newest first. */
  public async getFor(subject: InsightSubject, subjectId = 0): Promise<IInsight[]> {
    const insights = await this.repository.getBySubject(subject, subjectId);
    return insights.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  /** Every item's of one kind, by its id. */
  public async getAll(subject: InsightSubject): Promise<Map<number, IInsight[]>> {
    const byId = new Map<number, IInsight[]>();
    for (const insight of await this.repository.getAll()) {
      if (insight.subject !== subject) continue;
      byId.set(insight.subjectId, [...(byId.get(insight.subjectId) ?? []), insight]);
    }
    return byId;
  }

  public async save(insight: IInsight): Promise<IInsight> {
    const issues = validateInsight(insight);
    if (issues.length > 0) throw new Error(summariseIssues(issues));
    return this.repository.replace(insight);
  }

  public async delete(id: number): Promise<void> {
    await this.repository.delete(id);
  }
}
