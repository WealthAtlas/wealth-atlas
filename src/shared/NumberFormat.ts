/**
 * Every non-money figure becomes text here, one rule per kind, in the device's
 * locale (money is `MoneyFormat.ts`). Inputs are percents: `12.34` means 12.34%.
 * A figure that cannot be shown (missing, an IRR that did not converge, a share
 * of a zero total) reads "—", never "NaN%" or "0%".
 */

const NO_VALUE = '—';

const formatterCache = new Map<string, Intl.NumberFormat>();

function formatterFor(options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = JSON.stringify(options);
  const cached = formatterCache.get(key);
  if (cached) return cached;
  const formatter = new Intl.NumberFormat(undefined, options);
  formatterCache.set(key, formatter);
  return formatter;
}

function format(value: number | undefined, options: Intl.NumberFormatOptions): string {
  if (value === undefined || !Number.isFinite(value)) return NO_VALUE;
  return formatterFor(options).format(value);
}

function percent(digits: number, signed = false): Intl.NumberFormatOptions {
  return {
    style: 'percent',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    ...(signed && { signDisplay: 'exceptZero' }),
  };
}

/** Rounded to hundredths of a percent, with `|| 0` so -0.001 does not print as "-0.00%". */
export function roundReturn(value: number): number {
  return Math.round(value * 100) / 100 || 0;
}

/** A performance figure (XIRR, IRR, P/L %): "+12.34%", "-3.20%", "0.00%". */
export function formatReturn(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return NO_VALUE;
  return format(roundReturn(value) / 100, percent(2, true));
}

/** A quoted rate (loan interest, assumed return, inflation): "8.65%". */
export function formatRate(value: number | undefined): string {
  return format(value === undefined ? value : value / 100, percent(2));
}

/** A share of a whole (allocation, progress, term passed): "42.5%". */
export function formatShare(value: number | undefined): string {
  return format(value === undefined ? value : value / 100, percent(1));
}

/** Fund units or shares: up to three decimals, as statements give them. */
export function formatUnits(quantity: number | undefined): string {
  return format(quantity, { maximumFractionDigits: 3 });
}

/** A span of years: "4.5 years". */
export function formatYears(years: number | undefined): string {
  const text = format(years, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return text === NO_VALUE ? text : `${text} years`;
}
