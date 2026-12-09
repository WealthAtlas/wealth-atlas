import { describe, expect, it } from 'vitest';
import { Currency } from './Currency';
import { formatMoney, formatMoneyCompact, formatMoneyWhole } from './MoneyFormat';

describe('formatMoney', () => {
  it('drops decimals on a whole amount', () => {
    expect(formatMoney(35, Currency.GBP)).toBe('£35');
    expect(formatMoney(3483300, Currency.INR)).toBe('₹34,83,300');
  });

  it('shows both decimals on a fractional amount', () => {
    expect(formatMoney(283.5, Currency.GBP)).toBe('£283.50');
    expect(formatMoney(22856440.2, Currency.INR)).toBe('₹2,28,56,440.20');
  });

  it('treats sub-paise float noise as whole', () => {
    expect(formatMoney(0.1 + 0.2 + 99.7, Currency.GBP)).toBe('£100');
  });
});

describe('formatMoneyWhole', () => {
  it('rounds a computed figure to whole units', () => {
    expect(formatMoneyWhole(123456.78, Currency.INR)).toBe('₹1,23,457');
    expect(formatMoneyWhole(-0.4, Currency.GBP)).toBe('£0');
  });
});

describe('formatMoneyCompact', () => {
  it('uses lakh and crore for rupees', () => {
    expect(formatMoneyCompact(1234567, Currency.INR)).toBe('₹12.35L');
    expect(formatMoneyCompact(12345678, Currency.INR)).toBe('₹1.23Cr');
  });

  it('uses K and M elsewhere, and keeps the sign', () => {
    expect(formatMoneyCompact(1234567, Currency.USD)).toBe('$1.23M');
    expect(formatMoneyCompact(-1234567, Currency.USD)).toBe('-$1.23M');
  });

  it('leaves anything under a lakh in full', () => {
    expect(formatMoneyCompact(99999.6, Currency.INR)).toBe('₹1,00,000');
    expect(formatMoneyCompact(12345.67, Currency.INR)).toBe('₹12,346');
  });
});
