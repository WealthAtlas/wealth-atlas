import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const stored = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
  removeItem: (key: string) => void stored.delete(key),
  clear: () => stored.clear(),
});

/** The runner's disk: the newest copy last. */
let disk: { at: string; value: unknown }[] = [];
let replaced: unknown[] = [];
let full = false;
let meanwhile: (() => Promise<unknown>) | undefined;
vi.mock('./Runner', () => ({
  hasRunnerKey: () => true,
  store: async (name: string, value: object) => {
    if (full) throw new Error('disk full');
    await meanwhile?.();
    const at = new Date(Date.now() + disk.length).toISOString();
    if (name.endsWith('/replaced')) replaced.push(value);
    else disk.push({ at, value: JSON.parse(JSON.stringify(value)) });
    return { at };
  },
  lastStored: async () => disk.at(-1),
}));

import { Currency } from '@/shared/Currency';
import { defaultSettings, SETTINGS_ID } from '@/shared/Settings';
import { AutoBackupService } from './AutoBackupService';
import { ALL_TABLES, db } from './database';

const expense = (id: number) => ({
  id,
  amount: 250,
  currency: Currency.INR,
  date: new Date('2026-06-15'),
  category: 'Groceries',
  isEssential: true,
  description: '',
});

beforeEach(async () => {
  full = false;
  meanwhile = undefined;
  await db.transaction('rw', ALL_TABLES, async () => {
    for (const table of ALL_TABLES) await table.clear();
  });
  disk = [];
  replaced = [];
  stored.clear();
});

describe('AutoBackupService', () => {
  it('never saves a database without records, also when asked', async () => {
    await db.settings.put(defaultSettings());
    await AutoBackupService.saveIfDue();
    await AutoBackupService.save();
    expect(disk).toHaveLength(0);
  });

  it('saves once for a change, and again for the next one', async () => {
    await db.expenses.add(expense(1));
    await AutoBackupService.saveIfDue();
    await AutoBackupService.saveIfDue();
    expect(disk).toHaveLength(1);

    await db.expenses.add(expense(2));
    await AutoBackupService.saveIfDue();
    expect(disk).toHaveLength(2);
  });

  it('tries again after a failure', async () => {
    await db.expenses.add(expense(1));
    full = true;
    await expect(AutoBackupService.saveIfDue()).rejects.toThrow('disk full');
    full = false;
    await AutoBackupService.saveIfDue();
    expect(disk).toHaveLength(1);
  });

  it('restores everything but the secrets, and saves what was there first', async () => {
    await db.settings.put({ ...defaultSettings(), secrets: { KEY: 'abc123' } });
    await db.expenses.add(expense(1));
    await AutoBackupService.save();
    expect(JSON.stringify(disk)).not.toContain('abc123');
    const { at } = disk[0];

    await db.expenses.clear();
    await db.expenses.add(expense(2));
    await AutoBackupService.restore(at);

    expect(await db.expenses.toArray()).toEqual([expense(1)]);
    expect((await db.settings.get(SETTINGS_ID))?.secrets).toEqual({ KEY: 'abc123' });
    expect(disk).toHaveLength(1);
    expect(JSON.stringify(replaced)).toContain('"id":2');
    expect(JSON.stringify(replaced)).not.toContain('abc123');
  });

  it('restores nothing when what is here cannot be saved first', async () => {
    await db.expenses.add(expense(1));
    await AutoBackupService.save();
    await db.expenses.add(expense(2));
    full = true;

    await expect(AutoBackupService.restore(disk[0].at)).rejects.toThrow('disk full');
    expect(await db.expenses.count()).toBe(2);
  });

  it('restores nothing when an edit came after what is here was saved', async () => {
    await db.expenses.add(expense(1));
    await AutoBackupService.save();
    meanwhile = () => db.expenses.add(expense(2));

    await expect(AutoBackupService.restore(disk[0].at)).rejects.toThrow('changed meanwhile');
    expect(await db.expenses.count()).toBe(2);
  });

  it('restores only the copy that the user agreed to', async () => {
    await db.expenses.add(expense(1));
    await AutoBackupService.save();
    const { at } = disk[0];
    await db.expenses.add(expense(2));
    await AutoBackupService.save();

    await expect(AutoBackupService.restore(at)).rejects.toThrow('newer copy');
    expect(await db.expenses.count()).toBe(2);
  });
});
