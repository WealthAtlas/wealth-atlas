import { describe, expect, it } from 'vitest';
import { Currency } from './Currency';
import { formatMoney } from './MoneyFormat';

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
