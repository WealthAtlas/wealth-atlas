import { describe, expect, it } from 'vitest';
import { IRRCalculator } from './IRRCalculator';

/**
 * Pins behaviour that every historical value and IRR in the app is built on,
 * including the parts that look like bugs. Changing any of these shifts figures
 * the user has already seen, so it is a decision, not a tidy-up.
 */
const irr = IRRCalculator.getInstance();
const DAY = 24 * 60 * 60 * 1000;
const ON = new Date('2026-06-01');

function daysBefore(days: number): Date {
  return new Date(ON.getTime() - days * DAY);
}

describe('IRRCalculator.calculateIRR', () => {
  it('solves a plain two-year growth to its annual rate', () => {
    // 1000 → 1100 over 730 days: √1.1 − 1 ≈ 4.88% a year.
    const rate = irr.calculateIRR({
      transactions: [{ date: daysBefore(730), amount: 1000 }],
      value: 1100,
      valueUpdatedOn: ON,
    });
    expect(rate).toBeCloseTo(4.88, 1);
  });

  it('answers 0, not a guess, when there is nothing to solve', () => {
    const tx = [{ date: daysBefore(400), amount: 1000 }];
    expect(irr.calculateIRR({ transactions: [], value: 1000, valueUpdatedOn: ON })).toBe(0);
    expect(irr.calculateIRR({ transactions: tx, value: 0, valueUpdatedOn: ON })).toBe(0);
    expect(irr.calculateIRR({ transactions: tx, value: 1000, valueUpdatedOn: ON })).toBe(0);
  });

  it('caps the rate at +100%', () => {
    const rate = irr.calculateIRR({
      transactions: [{ date: daysBefore(100), amount: 1000 }],
      value: 1_000_000,
      valueUpdatedOn: ON,
    });
    expect(rate).toBe(100);
  });
});

describe('IRRCalculator.calculateFutureValueOnIRR', () => {
  it('leaves a payment made on the target date as it is', () => {
    expect(irr.calculateFutureValueOnIRR([{ date: ON, amount: 1000 }], 10, ON)).toBe(1000);
  });

  it('grows a payment less than a year old by one whole year', () => {
    // The documented rule: a 30-day-old payment at 10% is worth 1100, not ~1007.8.
    const value = irr.calculateFutureValueOnIRR([{ date: daysBefore(30), amount: 1000 }], 10, ON);
    expect(value).toBeCloseTo(1100, 6);
  });

  it('compounds a payment more than a year old for its actual length', () => {
    const value = irr.calculateFutureValueOnIRR([{ date: daysBefore(730), amount: 1000 }], 10, ON);
    expect(value).toBeCloseTo(1210, 6);
  });

  it('discounts a payment a few months ahead by one whole year', () => {
    const later = new Date(ON.getTime() + 60 * DAY);
    expect(irr.calculateFutureValueOnIRR([{ date: later, amount: 1100 }], 10, ON)).toBeCloseTo(
      1000,
      6
    );
  });
});
