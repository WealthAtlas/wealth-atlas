import { Currency } from '@/shared/Currency';
import { formatMoney, formatMoneyCompact, formatMoneyWhole } from '@/shared/MoneyFormat';

export class UIUtils {
  static formatMonth(month: Date): string {
    return month.toLocaleString('default', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  }

  /**
   * `currency` is required on purpose. It used to be optional and defaulted to
   * the rupee symbol, which is how cross-currency totals ended up rendered as
   * INR — an amount whose currency the caller cannot name should not compile.
   *
   * The formatting itself lives in `shared/MoneyFormat` so any caller can
   * share it; this adds only the `undefined` handling the UI needs.
   */
  public static formatCurrency(amount: number | undefined, currency: Currency): string {
    if (amount === undefined) return 'N/A';
    return formatMoney(amount, currency);
  }

  /** A computed figure (value, return, net worth) in whole units; see `formatMoneyWhole`. */
  public static formatValue(amount: number | undefined, currency: Currency): string {
    if (amount === undefined) return 'N/A';
    return formatMoneyWhole(amount, currency);
  }

  /** A headline or axis figure, shortened from a lakh up; see `formatMoneyCompact`. */
  public static formatCompact(amount: number | undefined, currency: Currency): string {
    if (amount === undefined) return 'N/A';
    return formatMoneyCompact(amount, currency);
  }

  /** A machine instant (a save, a sync), in the device's own zone and format. */
  public static formatTimestamp(date: Date): string {
    return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  }

  /** The time of a machine instant, to the second, in the device's own zone. */
  public static formatTime(date: Date): string {
    return date.toLocaleTimeString(undefined, { timeStyle: 'medium' });
  }

  /**
   * Renders a calendar date. Pinned to UTC, and that is the whole point: the
   * stored value is UTC midnight, so formatting it in the browser's zone shows
   * the *previous* day anywhere behind UTC — a user in New York enters 1 Jan and
   * the card reads 31 Dec. `timeZone: 'UTC'` is what makes the date read back as
   * the one that was typed, on every device.
   *
   * Only for date-only fields. A machine timestamp (`updatedAt`, a value-refresh
   * stamp) is a real instant and is shown in local time.
   */
  public static formatDate(date: Date): string {
    return date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
  }

  /** A calendar date in the browser's own short format, still read as UTC. */
  public static formatDateForInput(date: Date | undefined): string {
    if (!date) return '';
    return date.toISOString().split('T')[0];
  }
}
