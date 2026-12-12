import { describe, expect, it } from 'vitest';
import { formatAmountText, formatNumberText, parseNumberText } from './AmountText';

describe('formatAmountText', () => {
  it('trims trailing zeros without eating integer ones', () => {
    expect(formatAmountText(100)).toBe('100');
    expect(formatAmountText(10.5)).toBe('10.5');
    expect(formatAmountText(10.25)).toBe('10.25');
    expect(formatAmountText(0)).toBe('');
  });
});

describe('parseNumberText', () => {
  it('reads digits within the decimal limit', () => {
    expect(parseNumberText('12.345', 3)).toEqual({ ok: true, value: 12.345 });
    expect(parseNumberText('7', 0)).toEqual({ ok: true, value: 7 });
  });

  it('treats empty and a lone point as no value', () => {
    expect(parseNumberText('', 2)).toEqual({ ok: true, value: undefined });
    expect(parseNumberText('.', 2)).toEqual({ ok: true, value: undefined });
  });

  it('refuses what would change the figure', () => {
    expect(parseNumberText('1.2345', 3)).toEqual({ ok: false });
    expect(parseNumberText('1.5', 0)).toEqual({ ok: false });
    expect(parseNumberText('1,000', 2)).toEqual({ ok: false });
    expect(parseNumberText('1e5', 2)).toEqual({ ok: false });
    expect(parseNumberText('-3', 2)).toEqual({ ok: false });
  });
});

describe('formatNumberText', () => {
  it('trims trailing decimal zeros only', () => {
    expect(formatNumberText(70, 0)).toBe('70');
    expect(formatNumberText(1.5, 3)).toBe('1.5');
    expect(formatNumberText(0, 2)).toBe('0');
    expect(formatNumberText(undefined, 2)).toBe('');
  });

  it('rounds to the field limit', () => {
    expect(formatNumberText(1.23456, 3)).toBe('1.235');
  });
});
