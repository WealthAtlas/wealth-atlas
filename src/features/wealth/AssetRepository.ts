import { IAsset } from './Asset';
import { db } from '@/platform/database';

export class AssetRepository {
  async create(asset: IAsset): Promise<IAsset> {
    const id = await db.assets.add(asset);
    return { ...asset, id };
  }

  async getAll(): Promise<IAsset[]> {
    return await db.assets.toArray();
  }

  async getById(id: number): Promise<IAsset | undefined> {
    return await db.assets.get(id);
  }

  async update(updates: IAsset): Promise<IAsset> {
    await db.assets.update(updates.id, updates);
    return { ...updates };
  }

  /**
   * Two columns only: a whole row read before the script's network call would
   * overwrite an edit made meanwhile, and spreading an `Asset` embeds its
   * transactions in the row.
   */
  async updateScriptValue(id: number, scriptValue: number, updatedAt: Date): Promise<void> {
    await db.assets.update(id, { scriptValue, scriptValueUpdatedAt: updatedAt });
  }

  async delete(id: number): Promise<void> {
    await db.assets.delete(id);
  }
}
