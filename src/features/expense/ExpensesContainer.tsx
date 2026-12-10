import { ExpenseSummary, ExpensesPage } from './ExpensePage';
import { useNotification } from '@/ui/NotificationContext';
import { useConfirmDelete } from '@/ui/useConfirmDelete';
import { useLoaded } from '@/ui/useLoaded';
import { Expense } from './Expense';
import { computeExpenseBreakdown, ExpenseService, groupByMonth } from './ExpenseService';
import { useCurrency } from '@/ui/CurrencyContext';
import { addUtcMonths, utcMonthStart, utcToday } from '@/shared/DateUtils';
import { Logger } from '@/shared/Logger';
import { useCallback, useMemo, useState } from 'react';
import { ExpenseFormContainer } from './ExpenseFormContainer';

export function ExpensesContainer() {
  const { notify } = useNotification();
  const { converter } = useCurrency();
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [expenseToEdit, setExpenseToEdit] = useState<Expense>();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [confirmDelete, confirmDialog] = useConfirmDelete();
  const expenseService = useMemo(() => new ExpenseService(), []);
  const [monthlyExpenses, loadExpenses, isLoading] = useLoaded(
    useCallback(() => expenseService.getMonthlyExpenses(), [expenseService]),
    [],
    'expenses'
  );

  const deleteExpense = useCallback(
    async (id: number) => {
      try {
        await expenseService.deleteExpense(id);
        await loadExpenses();
      } catch (error) {
        Logger.error('Failed to delete expense:', error);
        notify('Could not delete the expense', 'error');
      }
    },
    [expenseService, loadExpenses, notify]
  );

  const allExpenses = useMemo(
    () => monthlyExpenses.flatMap(month => month.expenses),
    [monthlyExpenses]
  );

  const unratedCurrencies = useMemo(
    () => converter.getUnratedCurrencies(allExpenses.map(expense => expense.currency)),
    [allExpenses, converter]
  );

  const categories = useMemo(
    () => [...new Set(allExpenses.map(expense => expense.category))].sort(),
    [allExpenses]
  );

  const filteredMonths = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    if (!needle && !category) return monthlyExpenses;
    return groupByMonth(
      allExpenses.filter(
        expense =>
          (!category || expense.category === category) &&
          (!needle ||
            expense.description.toLocaleLowerCase().includes(needle) ||
            expense.category.toLocaleLowerCase().includes(needle))
      )
    );
  }, [monthlyExpenses, allExpenses, search, category]);

  // Calendar months: this one so far, and it plus the eleven before it.
  const summary = useMemo((): ExpenseSummary | undefined => {
    const thisMonthStart = utcMonthStart(utcToday());
    const year = computeExpenseBreakdown(monthlyExpenses, converter, {
      from: addUtcMonths(thisMonthStart, -11),
    });
    if (year.expenseCount === 0) return undefined;
    return {
      currency: year.currency,
      thisMonth: computeExpenseBreakdown(monthlyExpenses, converter, { from: thisMonthStart })
        .total,
      lastTwelveMonths: year.total,
      averageMonth: year.averageMonthlyTotal,
      essentialPercent: year.total > 0 ? (year.essentialTotal / year.total) * 100 : 0,
    };
  }, [monthlyExpenses, converter]);

  return (
    <>
      <ExpensesPage
        isLoading={isLoading}
        hasExpenses={allExpenses.length > 0}
        monthlyExpenses={filteredMonths}
        converter={converter}
        unratedCurrencies={unratedCurrencies}
        summary={summary}
        categories={categories}
        category={category}
        search={search}
        onCategoryChange={setCategory}
        onSearchChange={setSearch}
        onAdd={() => setShowAddExpense(true)}
        onEdit={setExpenseToEdit}
        onDelete={id =>
          confirmDelete(
            'Delete this expense?',
            "It is removed from this month's totals. This cannot be undone.",
            () => void deleteExpense(id)
          )
        }
      />
      <ExpenseFormContainer
        open={showAddExpense}
        onClose={() => {
          setShowAddExpense(false);
          void loadExpenses();
        }}
      />
      {/* Mounted per use, so each opening starts from the expense it was given. */}
      {expenseToEdit && (
        <ExpenseFormContainer
          open
          expenseToEdit={expenseToEdit}
          onClose={() => {
            setExpenseToEdit(undefined);
            void loadExpenses();
          }}
        />
      )}
      {confirmDialog}
    </>
  );
}
