import { describe, expect, it } from 'vitest';
import { Currency } from '@/shared/Currency';
import { Expense, IExpense, validateExpense } from './Expense';
import { issueFor } from '@/shared/ValidationIssue';

const category = (stored: string) =>
  new Expense({
    id: 1,
    amount: 1,
    currency: Currency.INR,
    date: new Date('2026-01-01'),
    category: stored,
    isEssential: true,
    description: '',
  }).category;

describe('Expense category', () => {
  it('reads a stored enum key as its label and leaves everything else alone', () => {
    expect(category('DINING_OUT')).toBe('Dining Out');
    expect(category('Dining Out')).toBe('Dining Out');
    expect(category('Something Else')).toBe('Something Else');
    expect(category('toString')).toBe('toString');
  });
});

describe('validateExpense', () => {
  const EXPENSE: IExpense = {
    id: undefined,
    amount: 450,
    currency: Currency.INR,
    date: new Date('2024-02-01'),
    category: 'Groceries',
    isEssential: true,
    description: 'Weekly shop',
  };

  it('accepts a well-formed expense', () => {
    expect(validateExpense(EXPENSE)).toEqual([]);
  });

  it('rejects a zero amount', () => {
    expect(issueFor(validateExpense({ ...EXPENSE, amount: 0 }), 'amount')).toBeDefined();
  });

  it('rejects a legacy symbol currency', () => {
    const issues = validateExpense({ ...EXPENSE, currency: '$' as Currency });
    expect(issueFor(issues, 'currency')).toContain('Unsupported currency');
  });

  it('requires a category', () => {
    expect(issueFor(validateExpense({ ...EXPENSE, category: '' }), 'category')).toBeDefined();
  });
});
