import { describe, expect, it } from 'vitest';
import { Currency } from './Currency';
import { formatMoney, formatMoneyCompact, formatMoneyWhole } from './MoneyFormat';

/** What the device's own locale prints; non-rupee money must match it on any machine. */
function device(amount: number, currency: string, options: Intl.NumberFormatOptions = {}): string {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    ...options,
  }).format(amount);
}

describe('formatMoney', () => {
  it('drops decimals on a whole amount', () => {
    expect(formatMoney(3483300, Currency.INR)).toBe('₹34,83,300');
    expect(formatMoney(35, Currency.GBP)).toBe(device(35, 'GBP', { maximumFractionDigits: 0 }));
  });

  it('shows both decimals on a fractional amount', () => {
    expect(formatMoney(22856440.2, Currency.INR)).toBe('₹2,28,56,440.20');
    expect(formatMoney(283.5, Currency.GBP)).toBe(
      device(283.5, 'GBP', { minimumFractionDigits: 2 })
    );
  });

  it('treats sub-paise float noise as whole', () => {
    expect(formatMoney(0.1 + 0.2 + 99.7, Currency.INR)).toBe('₹100');
  });

  it('keeps the Indian grouping for rupees whatever the device locale', () => {
    expect(formatMoney(123456.5, Currency.INR)).toBe('₹1,23,456.50');
  });
});

describe('formatMoneyWhole', () => {
  it('rounds a computed figure to whole units', () => {
    expect(formatMoneyWhole(123456.78, Currency.INR)).toBe('₹1,23,457');
    expect(formatMoneyWhole(-0.4, Currency.INR)).toBe('₹0');
  });
});

describe('formatMoneyCompact', () => {
  it('uses lakh and crore for rupees', () => {
    expect(formatMoneyCompact(1234567, Currency.INR)).toBe('₹12.35L');
    expect(formatMoneyCompact(12345678, Currency.INR)).toBe('₹1.23Cr');
  });

  it('uses the device locale elsewhere, and keeps the sign', () => {
    const compact = { notation: 'compact', maximumFractionDigits: 2 } as const;
    expect(formatMoneyCompact(1234567, Currency.USD)).toBe(device(1234567, 'USD', compact));
    expect(formatMoneyCompact(-1234567, Currency.USD)).toBe(device(-1234567, 'USD', compact));
  });

  it('leaves anything under a lakh in full', () => {
    expect(formatMoneyCompact(99999.6, Currency.INR)).toBe('₹1,00,000');
    expect(formatMoneyCompact(12345.67, Currency.INR)).toBe('₹12,346');
  });
});
