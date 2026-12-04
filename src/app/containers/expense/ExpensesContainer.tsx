import { ExpenseSummary, ExpensesPage } from '@/app/components/pages/ExpensePage';
import { useNotification } from '@/app/components/providers/NotificationContext';
import { useConfirmDelete } from '@/app/utils/useConfirmDelete';
import { useLoaded } from '@/app/utils/useLoaded';
import { Expense } from '@/domain/entities/expenses/Expense';
import {
  computeExpenseBreakdown,
  expenseCurrencies,
  ExpenseService,
  groupByMonth,
} from '@/domain/services/ExpenseService';
import { addUtcMonths, utcMonthStart, utcToday } from '@/domain/utils/DateUtils';
import { Logger } from '@/domain/utils/Logger';
import { useCallback, useMemo, useState } from 'react';
import { ExpenseFormContainer } from './ExpenseFormContainer';

export function ExpensesContainer() {
  const { notify } = useNotification();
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

  // Expenses are reported in the currency they were paid in, so the page needs
  // the list of currencies rather than a base currency and a converter.
  const currencies = useMemo(() => expenseCurrencies(monthlyExpenses), [monthlyExpenses]);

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
  const summary = useMemo((): ExpenseSummary[] => {
    const thisMonthStart = utcMonthStart(utcToday());
    const thisMonth = computeExpenseBreakdown(monthlyExpenses, { from: thisMonthStart });
    return computeExpenseBreakdown(monthlyExpenses, {
      from: addUtcMonths(thisMonthStart, -11),
    }).map(year => ({
      currency: year.currency,
      thisMonth: thisMonth.find(month => month.currency === year.currency)?.total ?? 0,
      lastTwelveMonths: year.total,
      averageMonth: year.averageMonthlyTotal,
      essentialPercent: year.total > 0 ? (year.essentialTotal / year.total) * 100 : 0,
    }));
  }, [monthlyExpenses]);

  return (
    <>
      <ExpensesPage
        isLoading={isLoading}
        hasExpenses={allExpenses.length > 0}
        monthlyExpenses={filteredMonths}
        currencies={currencies}
        summary={summary}
        categories={categories}
        category={category}
        search={search}
        showAddExpense={showAddExpense}
        onCategoryChange={setCategory}
        onSearchChange={setSearch}
        setShowAddExpense={setShowAddExpense}
        onEdit={setExpenseToEdit}
        onDelete={id =>
          confirmDelete(
            'Delete this expense?',
            "It is removed from this month's totals. This cannot be undone.",
            () => void deleteExpense(id)
          )
        }
        refresh={loadExpenses}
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
