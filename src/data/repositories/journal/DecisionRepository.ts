import { db } from '@/platform/database';
import { DecisionEntry, IDecisionEntry } from '@/domain/entities/journal/DecisionEntry';

/**
 * The decision journal. Newest first, because that is the only order it is ever
 * read in — a journal is reviewed from the present backwards.
 */
export class DecisionRepository {
  public async getAll(): Promise<DecisionEntry[]> {
    const rows = await db.decisions.orderBy('createdAt').reverse().toArray();
    return rows.map(row => new DecisionEntry(row));
  }

  public async save(entry: IDecisionEntry): Promise<DecisionEntry> {
    const id = await db.decisions.put({ ...entry, id: entry.id });
    return new DecisionEntry({ ...entry, id });
  }

  public async delete(id: number): Promise<void> {
    await db.decisions.delete(id);
  }
}
