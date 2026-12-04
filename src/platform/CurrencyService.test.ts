import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });

import { db } from './database';
import { CurrencyService } from './CurrencyService';

describe('a rate script refresh', () => {
  it('keeps an edit made while the script was running', async () => {
    let release!: () => void;
    (globalThis as { gate?: Promise<void> }).gate = new Promise(resolve => (release = resolve));
    await db.currencyRates.add({
      code: 'USD',
      manualPerUnitInBase: 80,
      manualUpdatedAt: undefined,
      scriptPerUnitInBase: undefined,
      scriptUpdatedAt: undefined,
      script: 'exports.getValue = async function () { await gate; return 90; };',
    });

    const refresh = new CurrencyService().updateRates();
    await new Promise(resolve => setTimeout(resolve, 10));
    await db.currencyRates.where('code').equals('USD').modify({ manualPerUnitInBase: 85 });
    release();
    await refresh;

    const row = await db.currencyRates.where('code').equals('USD').first();
    expect(row).toMatchObject({ manualPerUnitInBase: 85, scriptPerUnitInBase: 90 });
  });
});
