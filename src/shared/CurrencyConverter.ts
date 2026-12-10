import { Currency } from './Currency';
import { round } from './MoneyFormat';
import { RATE_WINDOW_YEARS, RatePoint, rateForYear } from './YearlyRate';

/** How one currency has moved against another: a yearly rate over two stored years. */
export interface CurrencyDrift {
  from: Currency;
  to: Currency;
  /** Percent a year that one `from` buys more `to` (negative: fewer). */
  percent: number;
  firstYear: number;
  lastYear: number;
}

/**
 * Translates amounts between currencies for the length of one render.
 *
 * An amount with a date converts at the rate of its UTC year; without one, at today's rate. What was
 * paid therefore converts at the year it was paid and what is held at today's, so figures in the
 * primary currency include currency movement (`docs/yearly-currency-rates.md`). A year with no
 * stored rate is interpolated between its neighbours, today's live rate being the current year's
 * point (`rateForYear`).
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
  private readonly primaryCurrency: Currency;
  private readonly currentYear: number;
  /** Per currency, its usable rates by year, sorted: stored closed years, then today's. */
  private readonly points = new Map<Currency, RatePoint[]>();

  /**
   * `perUnitInBase`: today's units of the rate currency per one unit of the keyed currency;
   * `byYear`: the same, as yearly averages keyed by year. A stored current or future year is
   * ignored: today's rate covers it.
   */
  constructor(
    rateCurrency: Currency,
    perUnitInBase: Map<Currency, number>,
    primaryCurrency: Currency = rateCurrency,
    byYear: Map<Currency, Readonly<Record<string, number>>> = new Map(),
    currentYear: number = new Date().getUTCFullYear()
  ) {
    this.rateCurrency = rateCurrency;
    this.primaryCurrency = primaryCurrency;
    this.currentYear = currentYear;

    for (const currency of new Set([...perUnitInBase.keys(), ...byYear.keys()])) {
      const points: RatePoint[] = Object.entries(byYear.get(currency) ?? {})
        .map(([year, rate]): RatePoint => [Number(year), rate])
        .filter(([year, rate]) => year < currentYear && isUsableRate(rate));
      const today = perUnitInBase.get(currency);
      if (today !== undefined && isUsableRate(today)) points.push([currentYear, today]);
      if (points.length > 0)
        this.points.set(
          currency,
          points.sort((a, b) => a[0] - b[0])
        );
    }
  }

  /** The primary currency: what every cross-entity total is reported in. */
  public getBaseCurrency(): Currency {
    return this.primaryCurrency;
  }

  /** The currency every stored rate is quoted in. */
  public getRateCurrency(): Currency {
    return this.rateCurrency;
  }

  /** Whether an amount in `currency` can be shown in `to`, the primary currency unless given. */
  public hasRate(currency: Currency, to: Currency = this.primaryCurrency): boolean {
    return (
      currency === to || (this.rateOf(currency) !== undefined && this.rateOf(to) !== undefined)
    );
  }

  /**
   * The yearly rate at which `from` has gained on `to`, between the oldest and newest closed years
   * of the last `RATE_WINDOW_YEARS` with a stored average for both (the rate currency has every
   * year). Undefined for one currency or fewer than two such years. Projections assume it goes on.
   */
  public drift(from: Currency, to: Currency): CurrencyDrift | undefined {
    if (from === to) return undefined;
    const years = (currency: Currency) =>
      currency === this.rateCurrency
        ? undefined
        : new Set((this.points.get(currency) ?? []).map(([year]) => year));
    const fromYears = years(from);
    const toYears = years(to);
    const shared: number[] = [];
    for (let year = this.currentYear - RATE_WINDOW_YEARS; year < this.currentYear; year++)
      if ((fromYears?.has(year) ?? true) && (toYears?.has(year) ?? true)) shared.push(year);
    if (shared.length < 2) return undefined;
    const firstYear = shared[0];
    const lastYear = shared[shared.length - 1];
    const cross = (year: number) => this.rateOf(from, year)! / this.rateOf(to, year)!;
    const percent =
      (Math.pow(cross(lastYear) / cross(firstYear), 1 / (lastYear - firstYear)) - 1) * 100;
    return { from, to, percent, firstYear, lastYear };
  }

  /**
   * Converts between any two currencies. An unknown rate yields 0 rather than a
   * guess: a zero is visibly wrong and prompts the user to add the rate, whereas
   * falling back to 1:1 would understate a USD holding ~88-fold in a plausible
   * looking total. Callers that aggregate should report the unrated currencies
   * alongside the total — see `getUnratedCurrencies`.
   */
  public convert(amount: number, from: Currency, to: Currency, date?: Date): number {
    if (!Number.isFinite(amount) || amount === 0) return 0;
    if (from === to) return amount;

    const year = date ? date.getUTCFullYear() : this.currentYear;
    const fromRate = this.rateOf(from, year);
    const toRate = this.rateOf(to, year);
    if (fromRate === undefined || toRate === undefined || toRate === 0) return 0;

    return round((amount * fromRate) / toRate);
  }

  /** `date`: when the amount was paid, so it converts at that year's rate; omit for today's. */
  public toBase(amount: number, from: Currency, date?: Date): number {
    return this.convert(amount, from, this.primaryCurrency, date);
  }

  /**
   * The currencies whose missing rate keeps some of those given out of `to` (the primary currency
   * unless given). A `to` with no rate is named itself, since it is the one rate that needs adding.
   */
  public getUnratedCurrencies(
    currencies: Iterable<Currency>,
    to: Currency = this.primaryCurrency
  ): Currency[] {
    const unrated = new Set<Currency>();
    for (const currency of currencies) {
      if (this.hasRate(currency, to)) continue;
      unrated.add(this.rateOf(currency) === undefined ? currency : to);
    }
    return Array.from(unrated);
  }

  private rateOf(currency: Currency, year: number = this.currentYear): number | undefined {
    if (currency === this.rateCurrency) return 1;
    const points = this.points.get(currency);
    return points ? rateForYear(points, year) : undefined;
  }
}

function isUsableRate(rate: number): boolean {
  return Number.isFinite(rate) && rate > 0;
}
