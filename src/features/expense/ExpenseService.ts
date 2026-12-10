import { ExpenseRepository } from './ExpenseRepository';
import { Expense, IExpense } from './Expense';
import { MonthlyExpense } from './MonthlyExpense';
import { Currency } from '@/shared/Currency';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { monthKey, utcMonthStart } from '@/shared/DateUtils';

/**
 * Spending over a date range, in the primary currency, each expense at its year's rate.
 *
 * `MonthlyExpense` already knows how to total one month; this groups a filtered set
 * of expenses back into months and reuses those methods, so there is one definition
 * of what a category total means.
 */
export interface ExpenseCategoryTotal {
  category: string;
  amount: number;
  /** Share of `total`. */
  percentage: number;
  essentialAmount: number;
  nonEssentialAmount: number;
}

export interface ExpenseMonthTotal {
  /** YYYY-MM. */
  month: string;
  total: number;
  essential: number;
  nonEssential: number;
}

/** Every figure below is in `currency`, the primary currency. */
export interface ExpenseBreakdown {
  currency: Currency;
  /** Currencies with no rate, whose expenses counted as zero above. */
  unratedCurrencies: Currency[];
  total: number;
  essentialTotal: number;
  nonEssentialTotal: number;
  /** `total` divided by the number of months that actually had spending. */
  averageMonthlyTotal: number;
  expenseCount: number;
  /** Largest share first. */
  categories: ExpenseCategoryTotal[];
  /** Most recent month first. */
  monthly: ExpenseMonthTotal[];
}

function inRange(expense: Expense, from?: Date, to?: Date): boolean {
  if (from && expense.date.getTime() < from.getTime()) return false;
  if (to && expense.date.getTime() > to.getTime()) return false;
  return true;
}

/**
 * Expenses grouped by their UTC calendar month, most recent first. The one
 * grouping: `getMonthlyExpenses` uses it, a breakdown rebuckets with it because
 * a range can cut a month in half (the original `MonthlyExpense` would still
 * total all of it), and the page regroups a filtered list with it.
 */
export function groupByMonth(expenses: Expense[]): MonthlyExpense[] {
  const byMonth = new Map<string, MonthlyExpense>();

  for (const expense of expenses) {
    const key = monthKey(expense.date);
    let bucket = byMonth.get(key);
    if (!bucket) {
      bucket = new MonthlyExpense(utcMonthStart(expense.date), []);
      byMonth.set(key, bucket);
    }
    bucket.expenses.push(expense);
  }

  return Array.from(byMonth.values()).sort((a, b) => b.month.getTime() - a.month.getTime());
}

/**
 * The range's spending as one breakdown. A month a range cuts in half is re-bucketed,
 * because the incoming `MonthlyExpense` would still total all of it.
 */
export function computeExpenseBreakdown(
  monthlyExpenses: MonthlyExpense[],
  converter: CurrencyConverter,
  range: { from?: Date; to?: Date } = {}
): ExpenseBreakdown {
  const expenses = monthlyExpenses
    .flatMap(month => month.expenses)
    .filter(expense => inRange(expense, range.from, range.to));
  const buckets = groupByMonth(expenses);
  const sumOver = (read: (bucket: MonthlyExpense) => number): number =>
    buckets.reduce((sum, bucket) => sum + read(bucket), 0);

  const total = sumOver(bucket => bucket.getTotalAmount(converter));

  const categories: ExpenseCategoryTotal[] = Array.from(
    new Set(expenses.map(expense => expense.category))
  )
    .map(category => {
      const categoryBuckets = groupByMonth(
        expenses.filter(expense => expense.category === category)
      );
      const sumCategory = (read: (bucket: MonthlyExpense) => number): number =>
        categoryBuckets.reduce((sum, bucket) => sum + read(bucket), 0);
      const amount = sumCategory(bucket => bucket.getTotalAmount(converter));
      return {
        category,
        amount,
        percentage: total > 0 ? (amount / total) * 100 : 0,
        essentialAmount: sumCategory(bucket => bucket.getEssentialAmount(converter)),
        nonEssentialAmount: sumCategory(bucket => bucket.getNonEssentialAmount(converter)),
      };
    })
    .sort((a, b) => b.amount - a.amount);

  return {
    currency: converter.getBaseCurrency(),
    unratedCurrencies: converter.getUnratedCurrencies(expenses.map(expense => expense.currency)),
    total,
    essentialTotal: sumOver(bucket => bucket.getEssentialAmount(converter)),
    nonEssentialTotal: sumOver(bucket => bucket.getNonEssentialAmount(converter)),
    averageMonthlyTotal: buckets.length > 0 ? total / buckets.length : 0,
    expenseCount: expenses.length,
    categories,
    monthly: buckets.map(bucket => ({
      month: monthKey(bucket.month),
      total: bucket.getTotalAmount(converter),
      essential: bucket.getEssentialAmount(converter),
      nonEssential: bucket.getNonEssentialAmount(converter),
    })),
  };
}

export class ExpenseService {
  private readonly expenseRepository: ExpenseRepository;

  constructor() {
    this.expenseRepository = new ExpenseRepository();
  }

  public async createExpense(expense: IExpense): Promise<Expense> {
    return await this.expenseRepository.create(expense).then(this.toExpense);
  }

  public async getExpenses(): Promise<Expense[]> {
    return await this.expenseRepository.getAll().then(async expenses => {
      const expensePromises = expenses.map(expense => this.toExpense(expense));
      return (await Promise.all(expensePromises)).sort(
        (a, b) => a.date.getTime() - b.date.getTime()
      );
    });
  }

  public async getMonthlyExpenses(): Promise<MonthlyExpense[]> {
    const expenses = await this.expenseRepository.getAll();
    return groupByMonth(await Promise.all(expenses.map(expense => this.toExpense(expense))));
  }

  public async updateExpense(expense: IExpense): Promise<Expense> {
    return await this.expenseRepository.update(expense).then(this.toExpense);
  }

  public async deleteExpense(id: number): Promise<void> {
    await this.expenseRepository.delete(id);
  }

  private async toExpense(expense: IExpense): Promise<Expense> {
    return new Expense(expense);
  }
}
