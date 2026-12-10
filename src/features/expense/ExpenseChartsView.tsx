import { Box, Divider, FormControl, InputLabel, MenuItem, Select, Typography } from '@mui/material';
import React from 'react';
import { MonthlyExpense } from './MonthlyExpense';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { ExpenseCategoryChart } from './ExpenseCategoryChart';
import { ExpenseChart } from './MonthlyExpenseChart';

/**
 * The spending trend and the month's categories, in the primary currency.
 *
 * Selection state is held here rather than in a container: it is a view
 * preference, and no service is involved.
 */
export interface ExpenseChartsViewProps {
  monthlyExpenses: MonthlyExpense[];
  converter: CurrencyConverter;
}

function monthKeyOf(month: Date): string {
  return month.toISOString().substring(0, 7); // YYYY-MM
}

export function ExpenseChartsView({ monthlyExpenses, converter }: ExpenseChartsViewProps) {
  const availableMonths = React.useMemo(
    () =>
      monthlyExpenses
        .map(month => ({
          date: month.month,
          display: month.month.toLocaleDateString(undefined, {
            year: 'numeric',
            month: 'long',
            timeZone: 'UTC',
          }),
          key: monthKeyOf(month.month),
        }))
        .sort((a, b) => b.date.getTime() - a.date.getTime()), // Most recent first
    [monthlyExpenses]
  );

  const defaultMonthKey = React.useCallback(() => {
    const thisMonth = new Date().toISOString().substring(0, 7);
    const hasThisMonth = availableMonths.some(month => month.key === thisMonth);
    return hasThisMonth ? thisMonth : (availableMonths[0]?.key ?? '');
  }, [availableMonths]);

  const [selectedMonth, setSelectedMonth] = React.useState('');

  // Re-seeds when the data changes and drops the month that was selected.
  React.useEffect(() => {
    if (!selectedMonth || !availableMonths.some(month => month.key === selectedMonth)) {
      setSelectedMonth(defaultMonthKey());
    }
  }, [availableMonths, selectedMonth, defaultMonthKey]);

  const selectedMonthlyExpense = React.useMemo(
    () => monthlyExpenses.find(month => monthKeyOf(month.month) === selectedMonth),
    [monthlyExpenses, selectedMonth]
  );

  if (monthlyExpenses.length === 0) {
    return (
      <Box sx={{ textAlign: 'center', py: 4, color: 'text.secondary' }}>
        <Typography variant="body1">No expense data available</Typography>
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h6" gutterBottom>
        Monthly Expense Trends
      </Typography>
      <ExpenseChart monthlyExpenses={monthlyExpenses} converter={converter} />

      <Divider sx={{ my: 3 }} />

      <Typography variant="h6" gutterBottom>
        Expense Categories
      </Typography>
      <FormControl sx={{ minWidth: 200, mb: 3 }}>
        <InputLabel>Select Month</InputLabel>
        <Select
          value={selectedMonth}
          label="Select Month"
          onChange={e => setSelectedMonth(e.target.value)}
        >
          {availableMonths.map(month => (
            <MenuItem key={month.key} value={month.key}>
              {month.display}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
      <ExpenseCategoryChart monthlyExpense={selectedMonthlyExpense} converter={converter} />
    </Box>
  );
}
