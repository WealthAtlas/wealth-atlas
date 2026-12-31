import { IGoal } from './Goal';
import { db } from '@/platform/database';

export class GoalRepository {
  async create(goal: IGoal): Promise<IGoal> {
    const id = await db.goals.add(goal);
    return { ...goal, id };
  }

  async update(goal: IGoal): Promise<IGoal> {
    await db.goals.update(goal.id, goal);
    return goal;
  }

  async getById(id: number): Promise<IGoal | undefined> {
    return db.goals.get(id);
  }

  async getAll(): Promise<IGoal[]> {
    return await db.goals.toArray();
  }

  async delete(id: number): Promise<void> {
    await db.goals.delete(id);
  }
}
