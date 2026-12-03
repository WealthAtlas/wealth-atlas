import { useLoaded } from '@/app/utils/useLoaded';
import { useCallback, useMemo, useState } from 'react';
import { ExpenseService } from '../../../domain/services/ExpenseService';
import { ExpenseCardView } from '../../components/views/ExpenseCardView';

export interface ExpenseCardContainerProps {
  expenseId: number;
  deleteExpense: (id: number) => void;
  refresh: () => void;
}

export function ExpenseCardContainer({
  expenseId,
  deleteExpense,
  refresh,
}: ExpenseCardContainerProps) {
  const [showExpenseEdit, setShowExpenseEdit] = useState<boolean>(false);
  const expenseService = useMemo(() => new ExpenseService(), []);

  const [expense, fetchExpense] = useLoaded(
    useCallback(() => expenseService.getExpenseById(expenseId), [expenseService, expenseId]),
    undefined,
    'expense'
  );

  return (
    <>
      {expense && (
        <ExpenseCardView
          key={expense.id}
          expense={expense}
          showExpenseEdit={showExpenseEdit}
          setShowExpenseEdit={setShowExpenseEdit}
          deleteExpense={deleteExpense}
          refresh={() => {
            fetchExpense();
            refresh();
          }}
        />
      )}
    </>
  );
}
