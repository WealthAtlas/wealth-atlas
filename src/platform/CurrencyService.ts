import { withTransaction } from './database';
import { CurrencyRateRepository } from './CurrencyRateRepository';
import { SettingsRepository } from './SettingsRepository';
import { Currency } from '@/shared/Currency';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { CurrencyConfig } from '@/shared/CurrencyConfig';
import { CurrencyRate, liveRateScript } from '@/shared/CurrencyRate';
import { ISettings, normaliseCurrencies } from '@/shared/Settings';
import { Logger } from '@/shared/Logger';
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
      converter: this.buildConverter(settings.baseCurrency, rates),
      currencies: normaliseCurrencies(settings.currencies, settings.baseCurrency),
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
    const currencies = normaliseCurrencies(settings.currencies, settings.baseCurrency);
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
      const currencies = normaliseCurrencies(config.currencies, current.baseCurrency);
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
        });
      }

      return await this.settingsRepository.patch({ currencies });
    });
  }

  /**
   * Changing the base currency invalidates every stored rate: a row saying "88
   * units of base per USD" means something entirely different once the base is
   * USD, and a rate script fetching USD->INR would keep re-supplying the old
   * basis. Rather than rebase numbers that a script would immediately overwrite,
   * the rates are cleared so the user re-enters them against the new base. Until
   * they do, unrated currencies contribute 0 and the dashboard says so — the
   * failure is visible instead of a plausible wrong total.
   *
   * Callers must confirm with the user first; this is destructive.
   */
  public async setBaseCurrency(baseCurrency: Currency): Promise<ISettings> {
    const current = await this.settingsRepository.get();
    if (current.baseCurrency === baseCurrency) return current;

    return await withTransaction(async () => {
      await this.currencyRateRepository.clearAll();
      const saved = await this.settingsRepository.patch({ baseCurrency });
      Logger.info(
        `Base currency changed from ${current.baseCurrency} to ${baseCurrency}; stored rates cleared`
      );
      return saved;
    });
  }

  public async getRates(): Promise<CurrencyRate[]> {
    const rates = await this.currencyRateRepository.getAll();
    return rates.map(rate => new CurrencyRate(rate));
  }

  private buildConverter(baseCurrency: Currency, rates: CurrencyRate[]): CurrencyConverter {
    const perUnitInBase = new Map<Currency, number>();
    for (const rate of rates) {
      if (rate.code === baseCurrency) continue;
      const value = rate.getPerUnitInBase();
      if (value !== undefined) perUnitInBase.set(rate.code, value);
    }
    return new CurrencyConverter(baseCurrency, perUnitInBase);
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
      // a row deleted meanwhile (base currency changed) stays deleted.
      await AutoSyncService.withoutScheduling(() =>
        this.currencyRateRepository.updateScriptRate(rate.code, value, new Date())
      );
    } catch (error) {
      Logger.warn(`Failed to update script rate for ${rate.code}:`, error);
    }
  }
}
