import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from './database';
import { SettingsRepository } from './SettingsRepository';
import { Currency } from '@/shared/Currency';
import { SETTINGS_ID } from '@/shared/Settings';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });

const repo = new SettingsRepository();

beforeEach(() => db.settings.clear());

describe('SettingsRepository.patch', () => {
  it('seeds the defaults on an empty store and applies the change', async () => {
    const saved = await repo.patch({ baseCurrency: Currency.USD });
    expect(saved.id).toBe(SETTINGS_ID);
    expect(saved.baseCurrency).toBe(Currency.USD);
    expect(await db.settings.count()).toBe(1);
  });

  it('keeps the fields it was not asked to change', async () => {
    await repo.patch({ baseCurrency: Currency.USD });
    await repo.patch({ targetAllocation: [{ category: 'STOCK', targetPercent: 0 }] });
    const stored = await repo.get();
    expect(stored.baseCurrency).toBe(Currency.USD);
    expect(stored.targetAllocation).toEqual([{ category: 'STOCK', targetPercent: 0 }]);
  });

  it('does not lose either of two patches made together', async () => {
    await Promise.all([
      repo.patch({ baseCurrency: Currency.USD }),
      repo.patch({ targetAllocation: [{ category: 'GOLD', targetPercent: 10 }] }),
    ]);
    const stored = await repo.get();
    expect(stored.baseCurrency).toBe(Currency.USD);
    expect(stored.targetAllocation).toEqual([{ category: 'GOLD', targetPercent: 10 }]);
  });
});
