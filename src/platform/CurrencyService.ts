import { withTransaction } from './database';
import { CurrencyRateRepository } from './CurrencyRateRepository';
import { SettingsRepository } from './SettingsRepository';
import { Currency } from '@/shared/Currency';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { CurrencyConfig } from '@/shared/CurrencyConfig';
import { CurrencyRate, liveRateScript } from '@/shared/CurrencyRate';
import { ISettings, normaliseCurrencies, primaryCurrency } from '@/shared/Settings';
import { Logger } from '@/shared/Logger';
import { missingYears } from '@/shared/YearlyRate';
import { executeValueScript, recentlyFailed } from './ScriptExecutor';
import { AutoSyncService } from './sync/AutoSyncService';

/**
 * Owns the base currency and the exchange rates every cross-entity total is
 * reported through. Rate scripts refresh like asset value scripts: at most once
 * a day, the write suppressed from sync, a failure retried after an hour.
 */

export class CurrencyService {
  private readonly settingsRepository: SettingsRepository;
  private readonly currencyRateRepository: CurrencyRateRepository;

  constructor() {
    this.settingsRepository = new SettingsRepository();
    this.currencyRateRepository = new CurrencyRateRepository();
  }

  /**
   * Everything a render needs, read together so the converter and the currency
   * pickers can never disagree about the base currency.
   */
  public async getCurrencyState(): Promise<{
    converter: CurrencyConverter;
    currencies: Currency[];
    /** When the oldest rate in use was set: one stale rate makes every total that much stale. */
    ratesAsOf: Date | undefined;
  }> {
    const settings = await this.settingsRepository.get();
    const rates = await this.getRates();
    const stamps = rates
      .filter(rate => rate.code !== settings.baseCurrency)
      .map(rate => rate.getUpdatedAt())
      .filter(stamp => stamp !== undefined);

    return {
      converter: this.buildConverter(settings, rates),
      currencies: this.currenciesOf(settings),
      ratesAsOf: stamps.length ? new Date(Math.min(...stamps.map(Number))) : undefined,
    };
  }

  /**
   * Gives every configured currency without a rate script the keyless daily one and runs it.
   * A script the user wrote is kept, and so is a hand-entered rate: it wins again if edited later.
   * Returns the codes whose script still has no rate from the last day, since a run never throws.
   */
  public async useLiveRates(): Promise<Currency[]> {
    const settings = await this.settingsRepository.get();
    const rates = await this.getRates();
    const currencies = this.currenciesOf(settings);
    await this.saveConfig({
      currencies,
      rates: currencies
        .filter(code => code !== settings.baseCurrency)
        .map(code => {
          const rate = rates.find(candidate => candidate.code === code);
          return {
            code,
            perUnitInBase: rate?.manualPerUnitInBase,
            script: rate?.script ?? liveRateScript(code, settings.baseCurrency),
            byYear: rate?.byYear,
          };
        }),
    });
    await this.updateRates();
    return (await this.getRates())
      .filter(rate => rate.needsScriptExecution())
      .map(rate => rate.code);
  }

  /**
   * Replaces the currency list and every rate in one go — the shape the JSON
   * editor in Settings saves. Rates for currencies that are no longer configured
   * are deleted rather than left behind to reappear if the code is re-added.
   */
  public async saveConfig(config: CurrencyConfig): Promise<ISettings> {
    return await withTransaction(async () => {
      const current = await this.settingsRepository.get();
      const currencies = this.currenciesOf({ ...current, currencies: config.currencies });
      const existing = await this.currencyRateRepository.getAll();

      for (const rate of existing) {
        const stillConfigured = config.rates.some(candidate => candidate.code === rate.code);
        if (!stillConfigured && rate.id !== undefined) {
          await this.currencyRateRepository.delete(rate.id);
        }
      }

      for (const rate of config.rates) {
        const previous = existing.find(candidate => candidate.code === rate.code);
        const manualChanged = rate.perUnitInBase !== previous?.manualPerUnitInBase;
        await this.currencyRateRepository.save({
          id: previous?.id,
          code: rate.code,
          manualPerUnitInBase: rate.perUnitInBase,
          // A hand-entered rate only wins over the last script run if it is the
          // more recent of the two, so an edited number is stamped now.
          manualUpdatedAt:
            rate.perUnitInBase !== undefined && manualChanged
              ? new Date()
              : previous?.manualUpdatedAt,
          script: rate.script,
          // A rewritten script invalidates the value the old one produced.
          scriptPerUnitInBase:
            rate.script === previous?.script ? previous?.scriptPerUnitInBase : undefined,
          scriptUpdatedAt: rate.script === previous?.script ? previous?.scriptUpdatedAt : undefined,
          byYear: rate.byYear,
        });
      }

      return await this.settingsRepository.patch({ currencies });
    });
  }

  /**
   * Changes what totals are shown in; no stored figure changes. The rate currency moves with it
   * only while no rate row exists: a row, even a script with no value yet, is quoted against the
   * current rate currency.
   */
  public async setPrimaryCurrency(currency: Currency): Promise<ISettings> {
    return await withTransaction(async () => {
      const current = await this.settingsRepository.get();
      const noRates = (await this.currencyRateRepository.getAll()).length === 0;
      return await this.settingsRepository.patch({
        displayCurrency: currency,
        baseCurrency: noRates ? currency : current.baseCurrency,
        currencies: normaliseCurrencies(current.currencies, currency),
      });
    });
  }

  /** Adds or replaces closed years' average rates for one currency, keeping the rest of its row. */
  public async setYearlyRates(code: Currency, byYear: Record<string, number>): Promise<void> {
    await withTransaction(async () => {
      const previous = await this.currencyRateRepository.getByCode(code);
      await this.currencyRateRepository.save({
        manualPerUnitInBase: undefined,
        manualUpdatedAt: undefined,
        script: undefined,
        scriptPerUnitInBase: undefined,
        scriptUpdatedAt: undefined,
        ...previous,
        code,
        byYear: { ...previous?.byYear, ...byYear },
      });
    });
  }

  /**
   * Per configured currency other than the rate currency, the closed years with no stored average:
   * the last ten, reaching back to `firstUsedYears` (its oldest record, which the features know).
   * Those years' figures lean on an estimate.
   */
  public async getMissingRateYears(
    firstUsedYears: Partial<Record<Currency, number>>
  ): Promise<Partial<Record<Currency, number[]>>> {
    const settings = await this.settingsRepository.get();
    const rates = await this.getRates();
    const currentYear = new Date().getUTCFullYear();
    const missing: Partial<Record<Currency, number[]>> = {};
    for (const code of this.currenciesOf(settings)) {
      if (code === settings.baseCurrency) continue;
      const byYear = rates.find(rate => rate.code === code)?.byYear;
      const years = missingYears(byYear, firstUsedYears[code], currentYear);
      if (years.length > 0) missing[code] = years;
    }
    return missing;
  }

  /**
   * The gaps that move today's figures, for currencies in use (`firstUsedYears`) that have some
   * rate: last year's average missing, or no rate for today (figures then use the latest stored
   * year). A currency with no rate at all is left to the unrated-currency warning.
   */
  public async getRecentRateGaps(
    firstUsedYears: Partial<Record<Currency, number>>
  ): Promise<{ year: number; lastYear: Currency[]; today: Currency[] }> {
    const settings = await this.settingsRepository.get();
    const rates = await this.getRates();
    const year = new Date().getUTCFullYear() - 1;
    const gaps = { year, lastYear: [] as Currency[], today: [] as Currency[] };
    for (const [code, firstYear] of Object.entries(firstUsedYears)) {
      const rate = rates.find(candidate => candidate.code === code);
      const today = rate?.getPerUnitInBase();
      const hasYears = Object.keys(rate?.byYear ?? {}).length > 0;
      if (code === settings.baseCurrency || (today === undefined && !hasYears)) continue;
      if (firstYear! <= year && rate?.byYear?.[String(year)] === undefined)
        gaps.lastYear.push(code);
      if (today === undefined) gaps.today.push(code);
    }
    return gaps;
  }

  public async getRates(): Promise<CurrencyRate[]> {
    const rates = await this.currencyRateRepository.getAll();
    return rates.map(rate => new CurrencyRate(rate));
  }

  private currenciesOf(settings: ISettings): Currency[] {
    return normaliseCurrencies(
      settings.currencies,
      primaryCurrency(settings),
      settings.baseCurrency
    );
  }

  private buildConverter(settings: ISettings, rates: CurrencyRate[]): CurrencyConverter {
    const perUnitInBase = new Map<Currency, number>();
    const byYear = new Map<Currency, Record<string, number>>();
    for (const rate of rates) {
      if (rate.code === settings.baseCurrency) continue;
      const value = rate.getPerUnitInBase();
      if (value !== undefined) perUnitInBase.set(rate.code, value);
      if (rate.byYear) byYear.set(rate.code, rate.byYear);
    }
    return new CurrencyConverter(
      settings.baseCurrency,
      perUnitInBase,
      primaryCurrency(settings),
      byYear
    );
  }

  /** Runs any rate script that has gone stale. Never throws. */
  public async updateRates(): Promise<void> {
    const rates = await this.getRates();
    for (const rate of rates) {
      await this.updateRate(rate);
    }
  }

  private async updateRate(rate: CurrencyRate): Promise<void> {
    if (!rate.needsScriptExecution() || recentlyFailed(rate.script!)) return;

    try {
      const value = await executeValueScript(rate.script!);
      if (value === undefined || !Number.isFinite(value) || value <= 0) {
        Logger.warn(`Rate script for ${rate.code} returned an unusable value, skipping update.`);
        return;
      }
      // Stamped even when unchanged: the stamp is the once-a-day gate.
      Logger.info(`Updating script rate for ${rate.code} to ${value}`);
      // Automatic, like an asset's price refresh: it runs beside the startup pull,
      // and claiming it as an edit makes that pull refuse with a conflict. Two
      // columns only, so a pull or an edit made while the script ran survives;
      // a row deleted meanwhile (currency removed) stays deleted.
      await AutoSyncService.withoutScheduling(() =>
        this.currencyRateRepository.updateScriptRate(rate.code, value, new Date())
      );
    } catch (error) {
      Logger.warn(`Failed to update script rate for ${rate.code}:`, error);
    }
  }
}
