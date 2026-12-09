import { db } from '@/platform/database';
import { IPlanVersion, PlanVersion } from './PlanVersion';

/** Plan versions, append-only: ids grow with time, so the highest id is the current plan. */
export class PlanRepository {
  /** Newest first. */
  public async getAll(): Promise<PlanVersion[]> {
    const rows = await db.plans.reverse().toArray();
    return rows.map(row => new PlanVersion(row));
  }

  public async getLatest(): Promise<PlanVersion | undefined> {
    const row = await db.plans.orderBy(':id').last();
    return row && new PlanVersion(row);
  }

  public async add(version: IPlanVersion): Promise<PlanVersion> {
    const id = await db.plans.add(version);
    return new PlanVersion({ ...version, id });
  }
}
