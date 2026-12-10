import { IAsset } from './Asset';
import type { UpdateSpec } from 'dexie';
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
    // Dexie types a map field (`yearEndValues`) as dotted key paths a whole row lacks.
    await db.assets.update(updates.id, updates as unknown as UpdateSpec<IAsset>);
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

  /** One column, so an edit made meanwhile on another field is kept; the map is written whole. */
  async updateYearEndValues(
    id: number,
    yearEndValues: Record<string, number> | undefined
  ): Promise<void> {
    await db.assets.update(id, { yearEndValues });
  }

  async delete(id: number): Promise<void> {
    await db.assets.delete(id);
  }
}
