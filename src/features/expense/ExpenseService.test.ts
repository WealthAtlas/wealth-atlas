import { describe, expect, it } from 'vitest';
import { Expense, IExpense } from './Expense';

import { Currency } from '@/shared/Currency';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { computeExpenseBreakdown, groupByMonth } from './ExpenseService';

// A dollar was ₹80 in 2025 and is ₹88 today (the current year uses today's rate).
const converter = new CurrencyConverter(
  Currency.INR,
  new Map([[Currency.USD, 88]]),
  Currency.INR,
  new Map([[Currency.USD, { '2025': 80 }]])
);

const EXPENSE: IExpense = {
  id: 1,
  amount: 1000,
  currency: Currency.INR,
  date: new Date('2026-06-15'),
  category: 'Groceries',
  isEssential: true,
  description: 'weekly shop',
};

function expense(overrides: Partial<IExpense> = {}): Expense {
  return new Expense({ ...EXPENSE, ...overrides });
}

const months = groupByMonth;

function only(monthly: ReturnType<typeof groupByMonth>, range?: { from?: Date; to?: Date }) {
  return computeExpenseBreakdown(monthly, converter, range);
}

describe('computeExpenseBreakdown', () => {
  it('reports a zeroed breakdown in the primary currency for no expenses', () => {
    const breakdown = only([]);

    expect(breakdown.total).toBe(0);
    expect(breakdown.expenseCount).toBe(0);
    expect(breakdown.currency).toBe(Currency.INR);
  });

  it('totals every expense and splits essential from non-essential', () => {
    const breakdown = only(
      months([
        expense({ amount: 1000, isEssential: true }),
        expense({ amount: 400, isEssential: false, category: 'Dining Out' }),
      ])
    );

    expect(breakdown.total).toBe(1400);
    expect(breakdown.essentialTotal).toBe(1000);
    expect(breakdown.nonEssentialTotal).toBe(400);
    expect(breakdown.expenseCount).toBe(2);
    expect(breakdown.currency).toBe(Currency.INR);
  });

  it('reports categories largest first, with each share of the total', () => {
    const breakdown = only(
      months([
        expense({ amount: 250, category: 'Groceries' }),
        expense({ amount: 750, category: 'Rent' }),
      ])
    );

    expect(breakdown.categories.map(category => category.category)).toEqual(['Rent', 'Groceries']);
    expect(breakdown.categories[0].amount).toBe(750);
    expect(breakdown.categories[0].percentage).toBe(75);
    expect(breakdown.categories[1].percentage).toBe(25);
  });

  it('splits essential and non-essential within a single category', () => {
    const breakdown = only(
      months([
        expense({ amount: 300, category: 'Travel', isEssential: true }),
        expense({ amount: 200, category: 'Travel', isEssential: false }),
      ])
    );

    const travel = breakdown.categories[0];
    expect(travel.amount).toBe(500);
    expect(travel.essentialAmount).toBe(300);
    expect(travel.nonEssentialAmount).toBe(200);
  });

  it('groups by month, most recent first, and averages over months with spending', () => {
    const breakdown = only(
      months([
        expense({ amount: 100, date: new Date('2026-06-10') }),
        expense({ amount: 300, date: new Date('2026-07-10') }),
      ])
    );

    expect(breakdown.monthly.map(month => month.month)).toEqual(['2026-07', '2026-06']);
    expect(breakdown.monthly[0].total).toBe(300);
    expect(breakdown.averageMonthlyTotal).toBe(200);
  });

  it('excludes expenses outside the range', () => {
    const breakdown = only(
      months([
        expense({ amount: 100, date: new Date('2026-05-10') }),
        expense({ amount: 300, date: new Date('2026-07-10') }),
      ]),
      { from: new Date('2026-06-01') }
    );

    expect(breakdown.total).toBe(300);
    expect(breakdown.expenseCount).toBe(1);
  });

  // The incoming MonthlyExpense totals the whole month, so a range that cuts a
  // month in half has to be re-bucketed rather than reused.
  it('counts only the in-range part of a month the range cuts through', () => {
    const breakdown = only(
      months([
        expense({ amount: 100, date: new Date('2026-07-05') }),
        expense({ amount: 300, date: new Date('2026-07-25') }),
      ]),
      { from: new Date('2026-07-10'), to: new Date('2026-07-31') }
    );

    expect(breakdown.total).toBe(300);
    expect(breakdown.monthly).toHaveLength(1);
    expect(breakdown.monthly[0].total).toBe(300);
  });
});

describe('one breakdown across currencies', () => {
  it('adds every currency in the primary currency at each expense year rate', () => {
    const breakdown = only(
      months([
        expense({ amount: 1000, currency: Currency.INR, category: 'Rent' }),
        expense({
          amount: 5,
          currency: Currency.USD,
          category: 'Travel',
          date: new Date('2025-06-15'),
        }),
      ])
    );

    // 1000 + 5 × 80
    expect(breakdown.total).toBe(1400);
    expect(breakdown.categories.map(category => category.category)).toEqual(['Rent', 'Travel']);
    expect(breakdown.expenseCount).toBe(2);
    expect(breakdown.unratedCurrencies).toEqual([]);
  });

  it('names a currency with no rate, which counts as zero', () => {
    const breakdown = only(
      months([expense({ amount: 1000 }), expense({ amount: 20, currency: Currency.GBP })])
    );

    expect(breakdown.total).toBe(1000);
    expect(breakdown.unratedCurrencies).toEqual([Currency.GBP]);
  });
});

describe('groupByMonth', () => {
  it('groups by UTC month, most recent first, whatever the device zone', () => {
    const grouped = groupByMonth([
      expense({ id: 1, date: new Date('2026-05-01') }),
      expense({ id: 2, date: new Date('2026-06-30') }),
      expense({ id: 3, date: new Date('2026-06-01') }),
    ]);
    expect(grouped.map(month => month.month.toISOString().slice(0, 7))).toEqual([
      '2026-06',
      '2026-05',
    ]);
    expect(grouped[0].expenses).toHaveLength(2);
  });

  it('lists a month newest first without reordering it', () => {
    const [june] = groupByMonth([
      expense({ id: 1, date: new Date('2026-06-01') }),
      expense({ id: 2, date: new Date('2026-06-20') }),
    ]);
    expect(june.getSortedExpenses().map(item => item.id)).toEqual([2, 1]);
    expect(june.expenses.map(item => item.id)).toEqual([1, 2]);
  });
});
