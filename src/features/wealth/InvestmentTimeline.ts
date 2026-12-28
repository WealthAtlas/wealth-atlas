import { Currency } from '@/shared/Currency';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { addUtcDays, addUtcMonths, monthKey, utcToday } from '@/shared/DateUtils';
import { Logger } from '@/shared/Logger';
import { Asset } from './Asset';

export interface MonthlyInvestmentData {
  month: string;
  amount: number;
  date: Date;
}

export interface TimelineData {
  date: Date;
  investedAmount: number;
  assetValue: number;
  cumulativeInvested: number;
  cumulativeValue: number;
}

/**
 * Net invested per month, every month from the first transaction to `today`'s.
 * A month with no transaction is a real zero, not a gap: it shows the pause and
 * the average counts it.
 */
export function computeMonthlyInvestmentData(
  assets: Asset[],
  converter: CurrencyConverter,
  today: Date = utcToday()
): MonthlyInvestmentData[] {
  const monthlyMap = new Map<string, number>();

  assets.forEach(asset => {
    asset.getInvestments(today, false).forEach(investment => {
      // A gift is not a month's saving; the timeline still counts it as capital in.
      if (investment.isReceived() || investment.isDividend()) return;
      const key = monthKey(investment.date);
      // Net flow: a sell takes money out of the month, as in the timeline.
      const amount = converter.toBase(
        investment.getSignedAmount(),
        asset.currency,
        investment.date
      );
      monthlyMap.set(key, (monthlyMap.get(key) || 0) + amount);
    });
  });

  const months: MonthlyInvestmentData[] = [];
  const first = [...monthlyMap.keys()].sort()[0];
  if (!first) return months;
  for (let date = new Date(`${first}-01T00:00:00Z`); date <= today; date = addUtcMonths(date, 1)) {
    const month = date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
    months.push({ month, amount: monthlyMap.get(monthKey(date)) ?? 0, date });
  }
  return months;
}

/**
 * Net capital deployed against the modelled value, one point per month from the
 * first transaction to `today`: the last day of each month, and `today` for the
 * current one so the line ends at what the holdings are worth now. A month with
 * no transaction still gets a point, because the value keeps growing through it.
 *
 * Monthly, not per transaction: the value is a back-projection at one IRR (see
 * `calculateAssetValueAtDate`), so day-level readings promise precision it lacks.
 */
export function computeTimelineData(
  assets: Asset[],
  converter: CurrencyConverter,
  today: Date = utcToday()
): TimelineData[] {
  // Each investment carries its own asset's currency until converted — the
  // amount alone is not comparable.
  //
  // The amount is signed (`getSignedAmount`), not `getTotalAmount`: totals are
  // stored positive and the direction lives in `type`, so summing the raw totals
  // makes a sell *add* to the money put in.
  const monthlyInvested = new Map<string, number>();

  assets.forEach(asset => {
    asset.getInvestments(today, false).forEach(investment => {
      const key = monthKey(investment.date);
      const amount = converter.toBase(
        investment.getSignedAmount(),
        asset.currency,
        investment.date
      );
      monthlyInvested.set(key, (monthlyInvested.get(key) || 0) + amount);
    });
  });

  const timelineData: TimelineData[] = [];
  const first = [...monthlyInvested.keys()].sort()[0];
  if (!first) return timelineData;

  for (
    let start = new Date(`${first}-01T00:00:00Z`);
    start <= today;
    start = addUtcMonths(start, 1)
  ) {
    const monthEnd = addUtcDays(addUtcMonths(start, 1), -1);
    const date = monthEnd < today ? monthEnd : today;
    const investedAmount = monthlyInvested.get(monthKey(start)) ?? 0;
    // The line is the cost of what was held on `date`, the same figure as Invested
    // (plus received, so the value line does not jump on the day something is
    // received): a sell removes the cost of the units sold, not its proceeds.
    const cumulativeInvested = assets.reduce(
      (total, asset) =>
        total +
        asset.getTotalInvestedAmount(date, false, converter) +
        asset.getTotalReceivedAmount(date, false, converter),
      0
    );
    const assetValue = calculateAssetValueAtDate(assets, date, converter);
    timelineData.push({
      date,
      investedAmount,
      assetValue,
      cumulativeInvested,
      cumulativeValue: assetValue,
    });
  }

  return timelineData;
}

/**
 * `getValueOn` is already the value *as of* `date` — it grows only the
 * transactions dated on or before `date` at the asset's IRR. Scaling it by the
 * share of quantity held by then (what the removed `getWeightedValueOn` did)
 * discounted it a second time, crushing every point except the last toward zero
 * and drawing invested above value for years. See `computeTimelineData`'s test.
 *
 * Without stored year-end values the curve is a back-projection from a single IRR
 * fitted to today's value, so it is smooth and, for an asset with a positive IRR,
 * never dips below the invested line. With them it passes through each stored
 * year (`Asset.getValueOn`), and a real fall shows.
 */
function calculateAssetValueAtDate(
  assets: Asset[],
  date: Date,
  converter: CurrencyConverter
): number {
  return assets.reduce((total, asset) => {
    try {
      // At the rate of `date`'s year: the value is the own-currency back-projection.
      const value = asset.getValueOn(date);
      return total + converter.toBase(value || 0, asset.currency, date);
    } catch (error) {
      Logger.error(`Failed to calculate asset value for ${asset.name} at ${date}: ${error}`);
      // If calculation fails, return 0 for this asset at this date
      return total;
    }
  }, 0);
}

export function averageMonthlyInvestment(months: MonthlyInvestmentData[]): number {
  return months.length ? months.reduce((sum, item) => sum + item.amount, 0) / months.length : 0;
}

export interface AssetHistory {
  currency: Currency;
  timeline: TimelineData[];
  months: MonthlyInvestmentData[];
}

/** One asset's charts, in the primary currency, or in its own when that has no rate. */
export function computeAssetHistory(
  asset: Asset,
  converter: CurrencyConverter,
  today: Date = utcToday()
): AssetHistory {
  const rated = converter.hasRate(asset.currency)
    ? converter
    : new CurrencyConverter(asset.currency, new Map());
  return {
    currency: rated.getBaseCurrency(),
    timeline: computeTimelineData([asset], rated, today),
    months: computeMonthlyInvestmentData([asset], rated, today),
  };
}
