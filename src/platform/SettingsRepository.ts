import { db } from './database';
import { defaultSettings, ISettings, SETTINGS_ID } from '@/shared/Settings';

/**
 * The settings singleton. `get` never returns undefined: a store that has not
 * been seeded yet (a fresh install, or a snapshot pulled from a device running
 * an older schema) answers with the defaults rather than forcing every caller
 * to handle a missing row.
 */
export class SettingsRepository {
  public async get(): Promise<ISettings> {
    return (await db.settings.get(SETTINGS_ID)) ?? defaultSettings();
  }

  /**
   * Changes some fields and keeps the rest, reading and writing in one
   * transaction: a read here and a write later loses whatever another writer
   * (a sync pull, say) saved in between.
   */
  public async patch(changes: Partial<Omit<ISettings, 'id'>>): Promise<ISettings> {
    return db.transaction('rw', db.settings, async () =>
      this.save({ ...(await this.get()), ...changes })
    );
  }

  /** Adds or replaces one secret; `undefined` removes it. */
  public async setSecret(name: string, value: string | undefined): Promise<void> {
    await db.transaction('rw', db.settings, async () => {
      const settings = await this.get();
      const secrets = { ...settings.secrets };
      if (value === undefined) delete secrets[name];
      else secrets[name] = value;
      await this.save({ ...settings, secrets });
    });
  }

  public async save(settings: ISettings): Promise<ISettings> {
    const row = { ...settings, id: SETTINGS_ID };
    await db.settings.put(row);
    return row;
  }
}
