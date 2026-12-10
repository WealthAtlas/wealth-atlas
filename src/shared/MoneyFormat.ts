import { Currency, getCurrencySymbol } from './Currency';

/** Rupees keep the Indian grouping (lakh, crore); everything else reads in the device's locale. */
export function localeForCurrency(currency: Currency): string | undefined {
  return currency === Currency.INR ? 'en-IN' : undefined;
}

const formatterCache = new Map<string, Intl.NumberFormat>();

function formatterFor(currency: Currency, digits: 0 | 2): Intl.NumberFormat {
  const key = `${currency}:${digits}`;
  const cached = formatterCache.get(key);
  if (cached) return cached;

  const formatter = new Intl.NumberFormat(localeForCurrency(currency), {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  formatterCache.set(key, formatter);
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
    // Whole amounts drop ".00"; anything else shows both decimals ("£283.50", never "£283.5").
    const whole = Math.round(amount * 100) % 100 === 0;
    return formatterFor(currency, whole ? 0 : 2).format(amount);
  } catch {
    // An unrecognised code still has to render as something.
    return `${getCurrencySymbol(currency)}${amount.toLocaleString(localeForCurrency(currency), {
      maximumFractionDigits: 2,
    })}`;
  }
}

/**
 * A computed figure — a value, a return, a net worth — in whole units. Those come
 * from an IRR back-projection, so paise on them promise precision nobody has.
 * Money that actually moved (a transaction, an EMI, an expense) keeps `formatMoney`.
 */
export function formatMoneyWhole(amount: number, currency: Currency): string {
  // `|| 0`: Math.round(-0.4) is -0, which would print as "-₹0".
  return formatMoney(Math.round(amount) || 0, currency);
}

/** From here a figure is shortened (₹1L, $100K); below it the full amount reads fine. */
const COMPACT_FROM = 100_000;

/**
 * Short form for scanning — chart axes, headline strips: ₹12.35L, ₹1.23Cr in rupees,
 * $1.23M elsewhere. Below a lakh (100K) it is `formatMoneyWhole`.
 * Never for a figure someone reconciles against a statement.
 */
export function formatMoneyCompact(amount: number, currency: Currency): string {
  if (Math.abs(amount) < COMPACT_FROM) return formatMoneyWhole(amount, currency);
  try {
    return new Intl.NumberFormat(localeForCurrency(currency), {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      notation: 'compact',
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return formatMoneyWhole(amount, currency);
  }
}

/** Two decimal places. */
export function round(value: number): number {
  return Math.round(value * 100) / 100;
}
