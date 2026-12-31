import { IInsight, InsightSubject } from '@/shared/Insight';
import { db, withTransaction } from './database';

export class InsightRepository {
  async getBySubject(subject: InsightSubject, subjectId: number): Promise<IInsight[]> {
    return db.insights.where('[subject+subjectId]').equals([subject, subjectId]).toArray();
  }

  async getAll(): Promise<IInsight[]> {
    return db.insights.toArray();
  }

  /** Takes the place, and the id, of the last one on the same item and topic. */
  async replace(insight: IInsight): Promise<IInsight> {
    return withTransaction(async () => {
      const row = { ...insight };
      delete row.id;
      const last = (await this.getBySubject(row.subject, row.subjectId)).find(
        other => other.topic === row.topic
      );
      const id = await db.insights.put(last ? { ...row, id: last.id! } : row);
      return { ...row, id };
    });
  }

  async delete(id: number): Promise<void> {
    await db.insights.delete(id);
  }

  async deleteBySubject(subject: InsightSubject, subjectId: number): Promise<void> {
    await db.insights.where('[subject+subjectId]').equals([subject, subjectId]).delete();
  }
}
