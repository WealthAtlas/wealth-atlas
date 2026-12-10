/**
 * Yearly exchange rates: one average rate per closed year, stored per currency as
 * `byYear` (`docs/yearly-currency-rates.md`). A year with no stored rate is estimated on read,
 * never stored, so a rate entered later simply replaces the estimate.
 */

/** A known rate: [year, units of the rate currency per one unit]. */
export type RatePoint = readonly [year: number, rate: number];

/** Closed years a missing rate is listed for: at least this many before the current year. */
export const RATE_WINDOW_YEARS = 10;

/**
 * The rate for `year`, from known points sorted by year (the current year's point is today's live
 * rate). Between two points: linear interpolation. Before the first or after the last: that
 * point's rate, flat. No points: undefined.
 */
export function rateForYear(points: readonly RatePoint[], year: number): number | undefined {
  if (points.length === 0) return undefined;
  const next = points.findIndex(([known]) => known >= year);
  if (next === -1) return points[points.length - 1][1];
  if (next === 0 || points[next][0] === year) return points[next][1];
  const [y0, r0] = points[next - 1];
  const [y1, r1] = points[next];
  return r0 + ((r1 - r0) * (year - y0)) / (y1 - y0);
}

/**
 * The closed years with no stored rate, oldest first: the last `RATE_WINDOW_YEARS`, reaching back
 * to `firstUsedYear` when a record in the currency is older than that.
 */
export function missingYears(
  byYear: Readonly<Record<string, number>> | undefined,
  firstUsedYear: number | undefined,
  currentYear: number
): number[] {
  const from = Math.min(currentYear - RATE_WINDOW_YEARS, firstUsedYear ?? currentYear);
  const missing: number[] = [];
  for (let year = from; year < currentYear; year++) {
    if (byYear?.[String(year)] === undefined) missing.push(year);
  }
  return missing;
}
