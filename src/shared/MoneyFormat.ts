import { Currency, getCurrencySymbol } from './Currency';

/** Rupees read naturally in the Indian grouping; everything else does not. */
export function localeForCurrency(currency: Currency): string {
  return currency === Currency.INR ? 'en-IN' : 'en-US';
}

const formatterCache = new Map<Currency, Intl.NumberFormat>();

function formatterFor(currency: Currency): Intl.NumberFormat {
  const cached = formatterCache.get(currency);
  if (cached) return cached;

  const formatter = new Intl.NumberFormat(localeForCurrency(currency), {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    // Whole amounts read better without a trailing ".00", but a converted value
    // can land on paise, so allow two.
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  formatterCache.set(currency, formatter);
  return formatter;
}

/**
 * The one place an amount becomes a string, so every figure is labelled with the
 * same currency.
 *
 * `currency` is required on purpose: an amount whose currency the caller cannot
 * name should not compile.
 *
 * Formatting comes from Intl, so a newly configured currency gets its correct
 * symbol and grouping without anything being added here.
 */
export function formatMoney(amount: number, currency: Currency): string {
  try {
    return formatterFor(currency).format(amount);
  } catch {
    // An unrecognised code still has to render as something.
    return `${getCurrencySymbol(currency)}${amount.toLocaleString(localeForCurrency(currency), {
      maximumFractionDigits: 2,
    })}`;
  }
}

/** Two decimal places. */
export function round(value: number): number {
  return Math.round(value * 100) / 100;
}
