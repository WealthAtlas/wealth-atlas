import { EmptyState } from '@/app/components/common/EmptyState';
import { PageShell } from '@/app/components/common/PageShell';
import { StatRow } from '@/app/components/common/StatRow';
import { Search } from '@mui/icons-material';
import {
  Box,
  Card,
  CardContent,
  Chip,
  InputAdornment,
  Skeleton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { ReactNode } from 'react';
import { Expense } from '../../../domain/entities/expenses/Expense';
import { MonthlyExpense } from '../../../domain/entities/expenses/MonthlyExpense';
import { Currency } from '../../../domain/entities/shared/Currency';
import { ExpenseFormContainer } from '../../containers/expense/ExpenseFormContainer';
import { UIUtils } from '../../utils/UIUtils';
import { ExpenseChartsView } from '../views/ExpenseChartsView';
import { MonthlyExpenseView } from '../views/MonthlyExpenseView';

/** One currency's recent spending. Never converted, so each currency gets its own line. */
export interface ExpenseSummary {
  currency: Currency;
  thisMonth: number;
  lastTwelveMonths: number;
  averageMonth: number;
  essentialPercent: number;
}

export interface ExpensesPageProps {
  isLoading: boolean;
  /** Whether any expense exists, before the search and category filter. */
  hasExpenses: boolean;
  /** The filtered expenses, by month, most recent first. */
  monthlyExpenses: MonthlyExpense[];
  /**
   * Every currency spent in, largest first. Expenses are never converted, so the
   * charts cover one currency at a time and the user picks which.
   */
  currencies: Currency[];
  summary: ExpenseSummary[];
  categories: string[];
  /** Empty for every category. */
  category: string;
  search: string;
  showAddExpense: boolean;
  onCategoryChange: (category: string) => void;
  onSearchChange: (search: string) => void;
  setShowAddExpense: (show: boolean) => void;
  onEdit: (expense: Expense) => void;
  onDelete: (id: number) => void;
  refresh: () => void;
}

/** One line per currency, so two currencies are never read as one sum. */
function perCurrency(summary: ExpenseSummary[], read: (row: ExpenseSummary) => string): ReactNode {
  return summary.map(row => <div key={row.currency}>{read(row)}</div>);
}

export function ExpensesPage(props: ExpensesPageProps) {
  const money = (amount: number, currency: Currency) => UIUtils.formatCurrency(amount, currency);

  return (
    <>
      <ExpenseFormContainer
        open={props.showAddExpense}
        expenseToEdit={undefined}
        onClose={() => {
          props.setShowAddExpense(false);
          props.refresh();
        }}
      />
      <PageShell
        title="Expenses"
        primaryAction={{ label: 'Add expense', onClick: () => props.setShowAddExpense(true) }}
      >
        {props.summary.length > 0 && (
          <StatRow
            stats={[
              {
                label: 'This month',
                value: perCurrency(props.summary, row => money(row.thisMonth, row.currency)),
              },
              {
                label: 'Last 12 months',
                value: perCurrency(props.summary, row => money(row.lastTwelveMonths, row.currency)),
              },
              {
                label: 'Average month',
                value: perCurrency(props.summary, row => money(row.averageMonth, row.currency)),
              },
              {
                label: 'Essential',
                value: perCurrency(props.summary, row => `${Math.round(row.essentialPercent)}%`),
              },
            ]}
          />
        )}

        {props.isLoading ? (
          <Skeleton variant="rounded" height={360} sx={{ borderRadius: 3 }} />
        ) : !props.hasExpenses ? (
          <EmptyState
            title="No expenses yet"
            actionLabel="Add expense"
            onAction={() => props.setShowAddExpense(true)}
          >
            Record what you spend to see monthly totals, the essential share and where it goes.
          </EmptyState>
        ) : (
          <>
            <Stack
              direction={{ xs: 'column', md: 'row' }}
              spacing={2}
              alignItems={{ md: 'center' }}
              sx={{ mb: 3 }}
            >
              <TextField
                placeholder="Search expenses"
                value={props.search}
                onChange={event => props.onSearchChange(event.target.value)}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <Search fontSize="small" />
                      </InputAdornment>
                    ),
                  },
                  htmlInput: { 'aria-label': 'Search expenses' },
                }}
                sx={{ minWidth: { md: 280 } }}
              />
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                {['', ...props.categories].map(category => (
                  <Chip
                    key={category || 'all'}
                    label={category || 'All'}
                    color={props.category === category ? 'primary' : 'default'}
                    variant={props.category === category ? 'filled' : 'outlined'}
                    onClick={() => props.onCategoryChange(category)}
                  />
                ))}
              </Box>
            </Stack>

            {props.monthlyExpenses.length === 0 ? (
              <EmptyState title="No matching expenses">
                Nothing matches that search in this category.
              </EmptyState>
            ) : (
              <>
                <Card sx={{ mb: 3 }}>
                  <CardContent>
                    <ExpenseChartsView
                      monthlyExpenses={props.monthlyExpenses}
                      currencies={props.currencies}
                    />
                  </CardContent>
                </Card>

                <Typography variant="h6" component="h2" sx={{ mb: 2 }}>
                  By month
                </Typography>
                {props.monthlyExpenses.map((monthlyExpense, index) => (
                  <MonthlyExpenseView
                    key={monthlyExpense.month.toISOString()}
                    monthlyExpense={monthlyExpense}
                    defaultExpanded={index === 0}
                    onEdit={props.onEdit}
                    onDelete={props.onDelete}
                  />
                ))}
              </>
            )}
          </>
        )}
      </PageShell>
    </>
  );
}
