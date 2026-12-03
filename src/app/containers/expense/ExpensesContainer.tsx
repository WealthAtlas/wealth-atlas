import { useConfirmDelete } from '@/app/utils/useConfirmDelete';
import { useNotification } from '@/app/components/providers/NotificationContext';
import { ExpensesPage } from '@/app/components/pages/ExpensePage';
import { useLoaded } from '@/app/utils/useLoaded';
import { expenseCurrencies, ExpenseService } from '@/domain/services/ExpenseService';
import { Logger } from '@/domain/utils/Logger';
import React, { useCallback, useMemo } from 'react';

export function ExpensesContainer() {
  const { notify } = useNotification();
  const [showAddExpense, setShowAddExpense] = React.useState(false);
  const expenseService = React.useMemo(() => new ExpenseService(), []);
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

  const [confirmDelete, confirmDialog] = useConfirmDelete();
  const confirmDeleteExpense = useCallback(
    (id: number) =>
      confirmDelete(
        'Delete this expense?',
        "It is removed from this month's totals. This cannot be undone.",
        () => void deleteExpense(id)
      ),
    [confirmDelete, deleteExpense]
  );

  // Expenses are reported in the currency they were paid in, so the page needs
  // the list of currencies rather than a base currency and a converter.
  const currencies = useMemo(() => expenseCurrencies(monthlyExpenses), [monthlyExpenses]);

  return (
    <>
      <ExpensesPage
        isLoading={isLoading}
        monthlyExpenses={monthlyExpenses}
        currencies={currencies}
        showAddExpense={showAddExpense}
        setShowAddExpense={setShowAddExpense}
        deleteExpense={confirmDeleteExpense}
        refresh={loadExpenses}
      />
      {confirmDialog}
    </>
  );
}
