import { describe, expect, it } from 'vitest';
import { formatRate, formatReturn, formatShare, formatUnits, formatYears } from './NumberFormat';

// Values stay below 100,000 so en-US, en-GB and en-IN grouping agree.
describe('formatReturn', () => {
  it('signs and keeps two decimals', () => {
    expect(formatReturn(12.345)).toBe('+12.35%');
    expect(formatReturn(-3.2)).toBe('-3.20%');
  });

  it('shows no sign on zero or on what rounds to zero', () => {
    expect(formatReturn(0)).toBe('0.00%');
    expect(formatReturn(-0.001)).toBe('0.00%');
  });

  it('dashes a figure that cannot be shown', () => {
    expect(formatReturn(undefined)).toBe('—');
    expect(formatReturn(NaN)).toBe('—');
    expect(formatReturn(Infinity)).toBe('—');
  });
});

describe('formatRate', () => {
  it('keeps two decimals and no sign', () => {
    expect(formatRate(8.65)).toBe('8.65%');
    expect(formatRate(8.5)).toBe('8.50%');
  });
});

describe('formatShare', () => {
  it('keeps one decimal', () => {
    expect(formatShare(42.46)).toBe('42.5%');
    expect(formatShare(40)).toBe('40.0%');
    expect(formatShare(Infinity)).toBe('—');
  });
});

describe('formatUnits', () => {
  it('shows up to three decimals, grouped', () => {
    expect(formatUnits(1234.5678)).toBe('1,234.568');
    expect(formatUnits(50)).toBe('50');
    expect(formatUnits(0.5)).toBe('0.5');
  });
});

describe('formatYears', () => {
  it('keeps one decimal', () => {
    expect(formatYears(4.46)).toBe('4.5 years');
  });
});
