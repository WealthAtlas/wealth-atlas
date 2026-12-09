import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });

import { db } from './database';
import { CurrencyService } from './CurrencyService';
import { SettingsRepository } from './SettingsRepository';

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

describe('switching to live rates', () => {
  it('gives every rate without a script the daily ECB script, and runs it', async () => {
    await db.currencyRates.clear();
    await db.currencyRates.bulkAdd([
      {
        code: 'USD',
        manualPerUnitInBase: 80,
        manualUpdatedAt: new Date('2026-09-01'),
        script: undefined,
        scriptPerUnitInBase: undefined,
        scriptUpdatedAt: undefined,
      },
      {
        code: 'GBP',
        manualPerUnitInBase: undefined,
        manualUpdatedAt: undefined,
        script: 'exports.getValue = async function () { return 120; };',
        scriptPerUnitInBase: undefined,
        scriptUpdatedAt: undefined,
      },
    ]);
    const fetch = vi
      .spyOn(window, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ rates: { INR: 92.5 } })));

    await new CurrencyService().useLiveRates();

    expect(String(fetch.mock.calls[0][0])).toBe(
      'https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR'
    );
    const usd = await db.currencyRates.where('code').equals('USD').first();
    expect(usd).toMatchObject({ manualPerUnitInBase: 80, scriptPerUnitInBase: 92.5 });
    // A script the user wrote is theirs; it is not replaced.
    const gbp = await db.currencyRates.where('code').equals('GBP').first();
    expect(gbp?.script).toBe('exports.getValue = async function () { return 120; };');
    fetch.mockRestore();
  });
});

describe('the date rates are as of', () => {
  it('is the oldest rate in use, so one stale rate is not hidden by fresh ones', async () => {
    await db.currencyRates.clear();
    await db.currencyRates.bulkAdd([
      {
        code: 'USD',
        manualPerUnitInBase: 80,
        manualUpdatedAt: new Date('2026-09-01'),
        script: undefined,
        scriptPerUnitInBase: undefined,
        scriptUpdatedAt: undefined,
      },
      {
        code: 'GBP',
        manualPerUnitInBase: undefined,
        manualUpdatedAt: undefined,
        script: 'exports.getValue = async function () { return 120; };',
        scriptPerUnitInBase: 120,
        scriptUpdatedAt: new Date('2026-12-08'),
      },
    ]);

    const { ratesAsOf } = await new CurrencyService().getCurrencyState();

    expect(ratesAsOf).toEqual(new Date('2026-09-01'));
  });
});

describe('switching to live rates when a rate cannot be fetched', () => {
  it('names the currencies left without a live rate, so the user is told', async () => {
    await db.currencyRates.clear();
    // A code no earlier test fetched: script results are cached for five minutes.
    await new SettingsRepository().patch({ currencies: ['INR', 'AED'] });
    // Frankfurter answers an unsupported currency with no rates.
    const fetch = vi.spyOn(window, 'fetch').mockResolvedValue(new Response('{}'));

    const failed = await new CurrencyService().useLiveRates();

    expect(failed).toEqual(['AED']);
    fetch.mockRestore();
  });
});
