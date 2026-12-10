import { describe, expect, it } from 'vitest';
import { Currency } from '@/shared/Currency';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { Expense, IExpense } from './Expense';
import { MonthlyExpense } from './MonthlyExpense';

// A dollar is ₹80 in 2025 and ₹88 today; GBP has no rate.
const converter = new CurrencyConverter(
  Currency.INR,
  new Map([[Currency.USD, 88]]),
  Currency.INR,
  new Map([[Currency.USD, { '2025': 80 }]])
);

function expense(
  amount: number,
  currency: Currency,
  isEssential = true,
  category = 'Groceries',
  date = new Date('2025-06-15')
): Expense {
  const row: IExpense = {
    id: undefined,
    amount,
    currency,
    date,
    category,
    isEssential,
    description: 'x',
  };
  return new Expense(row);
}

function month(expenses: Expense[]): MonthlyExpense {
  return new MonthlyExpense(new Date(Date.UTC(2025, 5)), expenses);
}

describe('MonthlyExpense', () => {
  it('totals every currency in the primary currency at the expense year rate', () => {
    const monthly = month([expense(1000, Currency.INR), expense(50, Currency.USD)]);

    // 1000 + 50 × 80 (the 2025 rate, not today's 88)
    expect(monthly.getTotalAmount(converter)).toBe(5000);
  });

  it('splits essential from non-essential, adding back to the total', () => {
    const monthly = month([
      expense(1000, Currency.INR, true),
      expense(400, Currency.INR, false),
      expense(5, Currency.USD, false),
    ]);

    expect(monthly.getEssentialAmount(converter)).toBe(1000);
    expect(monthly.getNonEssentialAmount(converter)).toBe(800);
    expect(monthly.getEssentialAmount(converter) + monthly.getNonEssentialAmount(converter)).toBe(
      monthly.getTotalAmount(converter)
    );
  });

  it('totals a category across currencies', () => {
    const monthly = month([
      expense(1000, Currency.INR, true, 'Rent'),
      expense(10, Currency.USD, true, 'Rent'),
      expense(300, Currency.INR, true, 'Groceries'),
    ]);

    expect(monthly.getCategoryTotal(converter, 'Rent')).toBe(1800);
    expect(monthly.getCategoryTotal(converter, 'Groceries')).toBe(300);
    expect(monthly.getCategories().sort()).toEqual(['Groceries', 'Rent']);
  });

  it('counts a currency with no rate as zero and names it', () => {
    const monthly = month([expense(1000, Currency.INR), expense(20, Currency.GBP)]);

    expect(monthly.getTotalAmount(converter)).toBe(1000);
    expect(monthly.getUnratedCurrencies(converter)).toEqual([Currency.GBP]);
  });

  it('handles a month with no expenses', () => {
    const monthly = month([]);

    expect(monthly.getTotalAmount(converter)).toBe(0);
    expect(monthly.getUnratedCurrencies(converter)).toEqual([]);
  });
});
