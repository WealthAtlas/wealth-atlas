import { describe, expect, it } from 'vitest';
import {
  formatNumberText,
  formatTypedText,
  inputLocale,
  parseNumberText,
  syncNumberText,
} from './AmountText';

describe('parseNumberText', () => {
  it('reads digits within the decimal limit', () => {
    expect(parseNumberText('12.345', 3)).toEqual({ ok: true, value: 12.345 });
    expect(parseNumberText('7', 0)).toEqual({ ok: true, value: 7 });
  });

  it('treats empty and a lone point as no value', () => {
    expect(parseNumberText('', 2)).toEqual({ ok: true, value: undefined });
    expect(parseNumberText('.', 2)).toEqual({ ok: true, value: undefined });
  });

  it('reads a pasted formatted number', () => {
    expect(parseNumberText('1,23,456.50', 2)).toEqual({ ok: true, value: 123456.5 });
    expect(parseNumberText(' ₹1,000 ', 2)).toEqual({ ok: true, value: 1000 });
    expect(parseNumberText('£12,345\u00a0', 0)).toEqual({ ok: true, value: 12345 });
  });

  it('refuses what would change the figure', () => {
    expect(parseNumberText('1.2345', 3)).toEqual({ ok: false });
    expect(parseNumberText('1.5', 0)).toEqual({ ok: false });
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

  it('groups thousands, in lakhs for rupees', () => {
    expect(formatNumberText(1234567.5, 2)).toBe('1,234,567.5');
    expect(formatNumberText(1234567.5, 2, 'en-IN')).toBe('12,34,567.5');
  });

  it('rounds to the field limit', () => {
    expect(formatNumberText(1.23456, 3)).toBe('1.235');
  });
});

describe('syncNumberText', () => {
  it('keeps what is being typed when it already reads as the value', () => {
    expect(syncNumberText('1.', 1, 2)).toBe('1.');
    expect(syncNumberText('.', undefined, 2)).toBe('.');
    expect(syncNumberText('1.0', 1, 2)).toBe('1.0');
  });

  it('keeps a typed zero the caller stores as no value', () => {
    expect(syncNumberText('0.', undefined, 3)).toBe('0.');
  });

  it('follows a value changed from outside', () => {
    expect(syncNumberText('1.5', 2, 2)).toBe('2');
    expect(syncNumberText('', 7.5, 2)).toBe('7.5');
  });
});

describe('inputLocale', () => {
  it('groups rupees in lakhs and everything else in thousands', () => {
    expect(inputLocale('INR')).toBe('en-IN');
    expect(inputLocale('GBP')).toBe('en-US');
    expect(inputLocale(undefined)).toBe('en-US');
  });
});

describe('formatTypedText', () => {
  const typed = (text: string, caret = text.length) => formatTypedText(text, caret, 'en-IN');

  it('groups as the digits are typed', () => {
    expect(typed('1000')).toEqual({ text: '1,000', caret: 5 });
    expect(typed('1,0000')).toEqual({ text: '10,000', caret: 6 });
    expect(typed('14400000')).toEqual({ text: '1,44,00,000', caret: 11 });
    expect(formatTypedText('1234567', 7, 'en-US')).toEqual({ text: '1,234,567', caret: 9 });
  });

  it('leaves the decimal part as typed', () => {
    expect(typed('1234.')).toEqual({ text: '1,234.', caret: 6 });
    expect(typed('1234.50')).toEqual({ text: '1,234.50', caret: 8 });
    expect(typed('.')).toEqual({ text: '.', caret: 1 });
  });

  it('keeps the cursor after the same digit', () => {
    // "9" typed after the first digit of 1,000.
    expect(typed('19,000', 2)).toEqual({ text: '19,000', caret: 2 });
    expect(typed('91,00,000', 1)).toEqual({ text: '91,00,000', caret: 1 });
  });

  it('keeps leading zeros while a first digit is being replaced', () => {
    expect(typed(',000', 0)).toEqual({ text: '000', caret: 0 });
  });

  it('tidies a paste', () => {
    expect(typed('₹ 123456.5')).toEqual({ text: '1,23,456.5', caret: 10 });
  });
});
