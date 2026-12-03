import { useLoaded } from '@/app/utils/useLoaded';
import { useCallback, useMemo } from 'react';
import { ExpenseService } from '../../../domain/services/ExpenseService';
import {
  MonthlyCurrencyTotals,
  MonthlyExpenseView,
} from '../../components/views/MonthlyExpenseView';

export interface MonthlyExpenseViewContainerProps {
  month: Date;
  deleteExpense: (id: number) => void;
  refresh: () => void;
}

export function MonthlyExpenseViewContainer({
  month,
  deleteExpense,
  refresh,
}: MonthlyExpenseViewContainerProps) {
  const expenseService = useMemo(() => new ExpenseService(), []);

  const [monthlyExpense, fetchMonthlyExpense] = useLoaded(
    useCallback(
      async () =>
        (await expenseService.getMonthlyExpenses()).find(
          expense => new Date(expense.month).toISOString() === month.toISOString()
        ),
      [expenseService, month]
    ),
    undefined,
    'expenses for this month'
  );

  // One set of totals per currency spent this month. Expenses are not converted,
  // so nothing here changes when the base currency or a rate does.
  const currencyTotals: MonthlyCurrencyTotals[] = useMemo(() => {
    if (!monthlyExpense) return [];

    return monthlyExpense.getCurrencies().map(currency => ({
      currency,
      total: monthlyExpense.getTotalAmount(currency),
      essential: monthlyExpense.getEssentialAmount(currency),
      nonEssential: monthlyExpense.getNonEssentialAmount(currency),
    }));
  }, [monthlyExpense]);

  return (
    <>
      {monthlyExpense && (
        <MonthlyExpenseView
          key={monthlyExpense?.month.toISOString()}
          monthlyExpense={monthlyExpense}
          currencyTotals={currencyTotals}
          deleteExpense={deleteExpense}
          refresh={() => {
            fetchMonthlyExpense();
            refresh();
          }}
        />
      )}
    </>
  );
}
