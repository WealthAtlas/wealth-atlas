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

describe('changing the primary currency', () => {
  const usdRow = {
    code: 'USD',
    manualPerUnitInBase: 88,
    manualUpdatedAt: new Date('2026-09-01'),
    script: undefined,
    scriptPerUnitInBase: undefined,
    scriptUpdatedAt: undefined,
  };

  it('moves the rate currency with it while no rate is stored', async () => {
    await db.currencyRates.clear();
    await new SettingsRepository().patch({ baseCurrency: 'INR', displayCurrency: undefined });

    await new CurrencyService().setPrimaryCurrency('EUR');

    expect(await new SettingsRepository().get()).toMatchObject({
      baseCurrency: 'EUR',
      displayCurrency: 'EUR',
    });
  });

  it('keeps every stored rate and only changes what totals are shown in', async () => {
    await db.currencyRates.clear();
    await db.currencyRates.bulkAdd([usdRow, { ...usdRow, code: 'GBP', manualPerUnitInBase: 112 }]);
    await new SettingsRepository().patch({ baseCurrency: 'INR', displayCurrency: undefined });

    const service = new CurrencyService();
    await service.setPrimaryCurrency('GBP');

    expect(await new SettingsRepository().get()).toMatchObject({
      baseCurrency: 'INR',
      displayCurrency: 'GBP',
    });
    expect(await db.currencyRates.count()).toBe(2);
    const { converter, currencies } = await service.getCurrencyState();
    expect(converter.getBaseCurrency()).toBe('GBP');
    expect(converter.toBase(112, 'INR')).toBe(1);
    expect(currencies.slice(0, 2)).toEqual(['GBP', 'INR']);
  });
});

describe('yearly rates', () => {
  const year = new Date().getUTCFullYear();
  const day = (y: number) => new Date(Date.UTC(y, 5, 1));

  it('are saved from the editor, kept by live rates and used for dated amounts', async () => {
    await db.currencyRates.clear();
    await new SettingsRepository().patch({ baseCurrency: 'INR', displayCurrency: undefined });
    const service = new CurrencyService();
    const byYear = { [String(year - 2)]: 100 };

    await service.saveConfig({
      currencies: ['INR', 'GBP'],
      rates: [{ code: 'GBP', perUnitInBase: 120, byYear }],
    });
    const fetch = vi
      .spyOn(window, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ rates: { INR: 120 } })));
    await service.useLiveRates();
    fetch.mockRestore();

    expect((await db.currencyRates.where('code').equals('GBP').first())?.byYear).toEqual(byYear);
    const { converter } = await service.getCurrencyState();
    expect(converter.toBase(1, 'GBP', day(year - 2))).toBe(100);
    expect(converter.toBase(1, 'GBP')).toBe(120);
  });

  it('list the missing closed years, back to the oldest record in each currency', async () => {
    await db.currencyRates.clear();
    await new SettingsRepository().patch({
      baseCurrency: 'INR',
      displayCurrency: undefined,
      currencies: ['INR', 'GBP', 'USD', 'EUR'],
    });
    await db.currencyRates.add({
      code: 'GBP',
      manualPerUnitInBase: 120,
      manualUpdatedAt: new Date(),
      script: undefined,
      scriptPerUnitInBase: undefined,
      scriptUpdatedAt: undefined,
      byYear: { [String(year - 3)]: 100 },
    });

    const missing = await new CurrencyService().getMissingRateYears({
      GBP: year - 15,
      USD: year - 12,
    });

    expect(Object.keys(missing).sort()).toEqual(['EUR', 'GBP', 'USD']);
    expect(missing.GBP?.[0]).toBe(year - 15);
    expect(missing.GBP).not.toContain(year - 3);
    expect(missing.USD?.[0]).toBe(year - 12);
    expect(missing.EUR).toEqual(Array.from({ length: 10 }, (_, i) => year - 10 + i));
  });
});

describe('recent rate gaps', () => {
  it('name the currencies in use missing last year or today', async () => {
    const year = new Date().getUTCFullYear();
    const row = {
      manualPerUnitInBase: 120,
      manualUpdatedAt: new Date(),
      script: undefined,
      scriptPerUnitInBase: undefined,
      scriptUpdatedAt: undefined,
    };
    await db.currencyRates.clear();
    await new SettingsRepository().patch({ baseCurrency: 'INR', displayCurrency: undefined });
    await db.currencyRates.bulkAdd([
      { ...row, code: 'GBP', byYear: { [String(year - 1)]: 110 } },
      { ...row, code: 'USD', byYear: { [String(year - 2)]: 80 } },
      { ...row, code: 'EUR', manualPerUnitInBase: undefined, byYear: { [String(year - 1)]: 90 } },
      { ...row, code: 'AED' },
    ]);

    const gaps = await new CurrencyService().getRecentRateGaps({
      INR: year - 5,
      GBP: year - 5,
      USD: year - 5,
      EUR: year - 5,
      // First used this year: last year's rate does not matter.
      AED: year,
      // In use but no rate at all: the unrated warning covers it.
      JPY: year - 5,
    });

    expect(gaps).toEqual({ year: year - 1, lastYear: ['USD'], today: ['EUR'] });
  });
});
