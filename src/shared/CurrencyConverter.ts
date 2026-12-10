import { Currency } from './Currency';
import { round } from './MoneyFormat';

/**
 * Translates amounts between currencies for the length of one render.
 *
 * Deliberately date-agnostic: one rate per currency, applied to every amount
 * regardless of when it was transacted. That keeps per-entity returns honest —
 * because both the invested amount and the current value of an asset convert at
 * the same rate, every ratio (profit percentage, IRR, allocation share) is
 * unchanged by the conversion. Historical figures are therefore expressed in
 * today's money, which is the intended reading.
 *
 * Rates are stored against one rate currency; figures come out in the primary currency
 * (`getBaseCurrency`, `toBase`), converted through the rate currency. The two differ once the user
 * changes the primary currency after entering rates, which then never need rewriting.
 *
 * Pure and synchronous by design, so aggregation reducers can call it inline.
 * `CurrencyService` builds it from stored rates.
 */
export class CurrencyConverter {
  private readonly rateCurrency: Currency;
  private readonly perUnitInBase: Map<Currency, number>;
  private readonly primaryCurrency: Currency;

  /** `perUnitInBase`: units of the rate currency per one unit of the keyed currency. */
  constructor(
    rateCurrency: Currency,
    perUnitInBase: Map<Currency, number>,
    primaryCurrency: Currency = rateCurrency
  ) {
    this.rateCurrency = rateCurrency;
    this.perUnitInBase = perUnitInBase;
    this.primaryCurrency = primaryCurrency;
  }

  /** The primary currency: what every cross-entity total is reported in. */
  public getBaseCurrency(): Currency {
    return this.primaryCurrency;
  }

  /** The currency every stored rate is quoted in. */
  public getRateCurrency(): Currency {
    return this.rateCurrency;
  }

  /** Whether an amount in `currency` can be shown in the primary currency. */
  public hasRate(currency: Currency): boolean {
    return (
      currency === this.primaryCurrency ||
      (this.rateOf(currency) !== undefined && this.rateOf(this.primaryCurrency) !== undefined)
    );
  }

  /**
   * Converts between any two currencies. An unknown rate yields 0 rather than a
   * guess: a zero is visibly wrong and prompts the user to add the rate, whereas
   * falling back to 1:1 would understate a USD holding ~88-fold in a plausible
   * looking total. Callers that aggregate should report the unrated currencies
   * alongside the total — see `getUnratedCurrencies`.
   */
  public convert(amount: number, from: Currency, to: Currency): number {
    if (!Number.isFinite(amount) || amount === 0) return 0;
    if (from === to) return amount;

    const fromRate = this.rateOf(from);
    const toRate = this.rateOf(to);
    if (fromRate === undefined || toRate === undefined || toRate === 0) return 0;

    return round((amount * fromRate) / toRate);
  }

  public toBase(amount: number, from: Currency): number {
    return this.convert(amount, from, this.primaryCurrency);
  }

  /**
   * The currencies whose missing rate keeps some of those given out of the primary currency. A
   * primary currency with no rate is named itself, since it is the one rate that needs adding.
   */
  public getUnratedCurrencies(currencies: Iterable<Currency>): Currency[] {
    const unrated = new Set<Currency>();
    for (const currency of currencies) {
      if (this.hasRate(currency)) continue;
      unrated.add(this.rateOf(currency) === undefined ? currency : this.primaryCurrency);
    }
    return Array.from(unrated);
  }

  private rateOf(currency: Currency): number | undefined {
    if (currency === this.rateCurrency) return 1;
    const rate = this.perUnitInBase.get(currency);
    return rate !== undefined && Number.isFinite(rate) && rate > 0 ? rate : undefined;
  }
}
