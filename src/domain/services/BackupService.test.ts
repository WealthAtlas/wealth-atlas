import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The jsdom here has no localStorage, and the sync and AI state read it.
const stored = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
  removeItem: (key: string) => void stored.delete(key),
  clear: () => stored.clear(),
});
import { ALL_TABLES, db } from '@/data/database';
import { ValueModel } from '../entities/assets/ValueModel';
import { Currency } from '../entities/shared/Currency';
import { ISettings, SETTINGS_ID } from '../entities/shared/Settings';
import { BackupService } from './BackupService';

/**
 * Restore replaces the whole store, so these drive the real Dexie store
 * (through fake-indexeddb) rather than a mock: what matters is what is in it
 * afterwards.
 */

const SETTINGS = {
  id: SETTINGS_ID,
  ai: { presetId: 'openai', baseUrl: 'https://api.example', apiKey: 'secret-key', model: 'm' },
} as ISettings;

async function seed() {
  await db.assets.add({
    id: 1,
    name: 'Index fund',
    description: '',
    category: 'Mutual Fund',
    currency: Currency.INR,
    valueModel: ValueModel.MARKET_BASED,
    interestRate: undefined,
    maturityDate: undefined,
    maturityAmount: undefined,
    manualValue: 1000,
    manualValueUpdatedAt: new Date('2026-06-01T10:00:00Z'),
    script: undefined,
    scriptValue: undefined,
    scriptValueUpdatedAt: undefined,
  });
  await db.expenses.add({
    id: 1,
    amount: 250,
    currency: Currency.INR,
    date: new Date('2026-06-15'),
    category: 'Groceries',
    isEssential: true,
    description: 'weekly shop',
  });
  await db.settings.put(SETTINGS);
}

beforeEach(async () => {
  await db.transaction('rw', ALL_TABLES, async () => {
    for (const table of ALL_TABLES) await table.clear();
  });
});

describe('BackupService', () => {
  it('restores exactly what it exported, dates as dates', async () => {
    await seed();
    const file = await BackupService.exportData();

    await db.expenses.add({ ...(await db.expenses.get(1))!, id: 2 });
    await db.assets.delete(1);
    await BackupService.importData(file);

    expect(await db.expenses.toArray()).toHaveLength(1);
    const asset = await db.assets.get(1);
    expect(asset?.name).toBe('Index fund');
    expect(asset?.manualValueUpdatedAt).toEqual(new Date('2026-06-01T10:00:00Z'));
    expect((await db.expenses.get(1))?.date).toEqual(new Date('2026-06-15'));
  });

  it('leaves the API key out of the file and keeps the device’s own on restore', async () => {
    await seed();
    const file = await BackupService.exportData();
    expect(file).not.toContain('secret-key');

    await BackupService.importData(file);
    expect((await db.settings.get(SETTINGS_ID))?.ai?.apiKey).toBe('secret-key');
  });

  it('does not hand the key to a different provider', async () => {
    await seed();
    const backup = JSON.parse(await BackupService.exportData());
    backup.data.settings[0].ai.baseUrl = 'https://elsewhere.example';

    await BackupService.importData(JSON.stringify(backup));
    expect((await db.settings.get(SETTINGS_ID))?.ai?.apiKey).toBeUndefined();
  });

  it('refuses a file from a newer build and leaves the store as it was', async () => {
    await seed();
    const backup = JSON.parse(await BackupService.exportData());
    backup.version = '99.0.0';
    backup.data.expenses = [];

    await expect(BackupService.importData(JSON.stringify(backup))).rejects.toThrow();
    expect(await db.expenses.count()).toBe(1);
  });

  it('rolls the wipe back when a row cannot be written', async () => {
    await seed();
    const backup = JSON.parse(await BackupService.exportData());
    backup.data.expenses.push(backup.data.expenses[0]); // duplicate id: bulkAdd refuses

    await expect(BackupService.importData(JSON.stringify(backup))).rejects.toThrow();
    expect(await db.assets.count()).toBe(1);
    expect(await db.expenses.count()).toBe(1);
  });
});
