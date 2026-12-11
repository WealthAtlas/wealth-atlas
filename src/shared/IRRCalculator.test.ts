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

  it('ignores a zero-amount flow (a split or bonus that only adds units)', () => {
    const tx = [{ date: daysBefore(730), amount: 1000 }];
    const withBonus = [...tx, { date: daysBefore(100), amount: 0 }];
    const args = { value: 1100, valueUpdatedOn: ON };
    expect(irr.calculateIRR({ transactions: withBonus, ...args })).toBe(
      irr.calculateIRR({ transactions: tx, ...args })
    );
  });

  it('answers 0, not a guess, when there is nothing to solve', () => {
    const tx = [{ date: daysBefore(400), amount: 1000 }];
    expect(irr.calculateIRR({ transactions: [], value: 1000, valueUpdatedOn: ON })).toBe(0);
    expect(irr.calculateIRR({ transactions: tx, value: 0, valueUpdatedOn: ON })).toBe(0);
    expect(irr.calculateIRR({ transactions: tx, value: 1000, valueUpdatedOn: ON })).toBe(0);
  });

  it('solves a rate above 100% instead of capping it', () => {
    // A cap turned a mistyped price (pence read as pounds) into a believable
    // "+100%", hiding the mistake. Under the one-year rule, 1000 → 1,000,000 in
    // 100 days is 99,900%.
    const rate = irr.calculateIRR({
      transactions: [{ date: daysBefore(100), amount: 1000 }],
      value: 1_000_000,
      valueUpdatedOn: ON,
    });
    expect(rate / 99_900).toBeCloseTo(1, 6);
  });

  it('converges once a holding has a sell', () => {
    // Buy 100, sell half for 75 three years later, the rest worth 75 now. The
    // stepping search stopped after 1000 tries at 11.96%, which grows these flows
    // to 102, not the 75 recorded.
    const transactions = [
      { date: new Date('2020-01-01'), amount: 100 },
      { date: new Date('2023-01-01'), amount: -75 },
    ];
    const rate = irr.calculateIRR({ transactions, value: 75, valueUpdatedOn: ON });

    expect(irr.calculateFutureValueOnIRR(transactions, rate, ON)).toBeCloseTo(75, 6);
  });
});

describe('IRRCalculator.calculateFutureValueOnIRR', () => {
  it('leaves a payment made on the target date as it is', () => {
    expect(irr.calculateFutureValueOnIRR([{ date: ON, amount: 1000 }], 10, ON)).toBe(1000);
  });

  it('grows a payment less than a year old for its actual length', () => {
    // A 7% deposit made yesterday has earned a day of interest, not a year of it.
    const value = irr.calculateFutureValueOnIRR([{ date: daysBefore(1), amount: 1000 }], 7, ON);
    expect(value).toBeCloseTo(1000.19, 2);
  });

  it('rounds to one whole year when asked, for a holding too young to annualise', () => {
    const tx = [{ date: daysBefore(30), amount: 1000 }];
    expect(irr.calculateFutureValueOnIRR(tx, 10, ON, true)).toBeCloseTo(1100, 6);
  });

  it('compounds a payment more than a year old for its actual length', () => {
    const value = irr.calculateFutureValueOnIRR([{ date: daysBefore(730), amount: 1000 }], 10, ON);
    expect(value).toBeCloseTo(1210, 6);
  });

  it('discounts a payment a few months ahead for its actual length', () => {
    const later = new Date(ON.getTime() + 73 * DAY);
    expect(irr.calculateFutureValueOnIRR([{ date: later, amount: 1100 }], 10, ON)).toBeCloseTo(
      1100 / 1.1 ** 0.2,
      6
    );
  });
});
