import { describe, expect, it } from 'vitest';
import { Currency } from '../shared/Currency';
import { Expense } from './Expense';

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
