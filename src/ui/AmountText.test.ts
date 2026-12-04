import { describe, expect, it } from 'vitest';
import { formatAmountText } from './AmountText';

describe('formatAmountText', () => {
  it('trims trailing zeros without eating integer ones', () => {
    expect(formatAmountText(100)).toBe('100');
    expect(formatAmountText(10.5)).toBe('10.5');
    expect(formatAmountText(10.25)).toBe('10.25');
    expect(formatAmountText(0)).toBe('');
  });
});
