import { Currency } from '@/shared/Currency';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { Expense } from './Expense';

/**
 * A month's expenses, totalled in the primary currency: each expense converts at the
 * rate of its own year, so a past month keeps the figure it had then. A currency with
 * no rate counts as zero, and `getUnratedCurrencies` names it so the page can say so.
 */
export class MonthlyExpense {
  constructor(
    public month: Date,
    public expenses: Expense[]
  ) {}

  public getTotalAmount(converter: CurrencyConverter): number {
    return this.sum(converter, () => true);
  }

  public getEssentialAmount(converter: CurrencyConverter): number {
    return this.sum(converter, expense => expense.isEssential);
  }

  public getNonEssentialAmount(converter: CurrencyConverter): number {
    return this.sum(converter, expense => !expense.isEssential);
  }

  public getCategoryTotal(converter: CurrencyConverter, category: string): number {
    return this.sum(converter, expense => expense.category === category);
  }

  /** Categories spent in this month. */
  public getCategories(): string[] {
    return Array.from(new Set(this.expenses.map(expense => expense.category)));
  }

  public getUnratedCurrencies(converter: CurrencyConverter): Currency[] {
    return converter.getUnratedCurrencies(this.expenses.map(expense => expense.currency));
  }

  /** Newest first, as a copy: sorting `expenses` in place reordered the month for every other reader. */
  public getSortedExpenses(): Expense[] {
    return [...this.expenses].sort((a, b) => b.date.getTime() - a.date.getTime());
  }

  private sum(converter: CurrencyConverter, keep: (expense: Expense) => boolean): number {
    return this.expenses
      .filter(keep)
      .reduce(
        (total, expense) =>
          total + converter.toBase(expense.amount, expense.currency, expense.date),
        0
      );
  }
}
