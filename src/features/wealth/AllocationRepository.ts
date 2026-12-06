import { IAllocation } from './Allocation';
import { db } from '@/platform/database';

export class AllocationRepository {
  async create(allocation: IAllocation): Promise<IAllocation> {
    const id = await db.allocations.add(allocation);
    return { ...allocation, id };
  }

  async getByGoalId(goalId: number): Promise<IAllocation[]> {
    return await db.allocations.where('goalId').equals(goalId).toArray();
  }

  async getAll(): Promise<IAllocation[]> {
    return await db.allocations.toArray();
  }

  async deleteByAssetId(assetId: number): Promise<void> {
    await db.allocations.where('assetId').equals(assetId).delete();
  }

  async deleteByIds(ids: number[]): Promise<void> {
    await db.allocations.bulkDelete(ids);
  }

  async deleteByGoal(goalId: number): Promise<void> {
    await db.allocations.where('goalId').equals(goalId).delete();
  }
}
