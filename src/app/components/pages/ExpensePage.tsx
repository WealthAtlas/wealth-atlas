import { EmptyState } from '@/app/components/common/EmptyState';
import { PageShell } from '@/app/components/common/PageShell';
import { Box, Card, CardContent, Skeleton, Typography } from '@mui/material';
import { MonthlyExpense } from '../../../domain/entities/expenses/MonthlyExpense';
import { Currency } from '../../../domain/entities/shared/Currency';
import { ExpenseFormContainer } from '../../containers/expense/ExpenseFormContainer';
import { MonthlyExpenseViewContainer } from '../../containers/expense/MonthlyExpenseViewContainer';
import { ExpenseChartsView } from '../views/ExpenseChartsView';

export interface ExpensesPageProps {
  isLoading: boolean;
  monthlyExpenses: MonthlyExpense[];
  /**
   * Every currency spent in, largest first. Expenses are never converted, so the
   * charts cover one currency at a time and the user picks which.
   */
  currencies: Currency[];
  showAddExpense: boolean;
  setShowAddExpense: (show: boolean) => void;
  deleteExpense: (id: number) => void;
  refresh: () => void;
}

export function ExpensesPage({
  isLoading,
  monthlyExpenses,
  currencies,
  showAddExpense,
  setShowAddExpense,
  deleteExpense,
  refresh,
}: ExpensesPageProps) {
  return (
    <>
      <ExpenseFormContainer
        open={showAddExpense}
        expenseToEdit={undefined}
        onClose={() => {
          setShowAddExpense(false);
          refresh();
        }}
      />
      <PageShell
        title="Expenses"
        primaryAction={{ label: 'Add expense', onClick: () => setShowAddExpense(true) }}
      >
        {isLoading ? (
          <Skeleton variant="rounded" height={360} sx={{ borderRadius: 3 }} />
        ) : monthlyExpenses.length === 0 ? (
          <EmptyState
            title="No expenses yet"
            actionLabel="Add expense"
            onAction={() => setShowAddExpense(true)}
          >
            Record what you spend to see monthly totals, the essential share and where it goes.
          </EmptyState>
        ) : (
          <>
            <Card sx={{ mb: 3 }}>
              <CardContent>
                <ExpenseChartsView monthlyExpenses={monthlyExpenses} currencies={currencies} />
              </CardContent>
            </Card>

            <Typography variant="h6" component="h2" sx={{ mb: 2 }}>
              By month
            </Typography>
            <Box>
              {monthlyExpenses.map(monthlyExpense => (
                <MonthlyExpenseViewContainer
                  key={monthlyExpense.month.toISOString()}
                  month={monthlyExpense.month}
                  deleteExpense={deleteExpense}
                  refresh={refresh}
                />
              ))}
            </Box>
          </>
        )}
      </PageShell>
    </>
  );
}
