import { EmptyState } from '@/ui/EmptyState';
import { chartColors } from '@/ui/chartColors';
import { Box, Typography, useTheme } from '@mui/material';
import { PieChart } from '@mui/x-charts';
import { MonthlyExpense } from './MonthlyExpense';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { UIUtils } from '@/ui/UIUtils';

export interface ExpenseCategoryChartProps {
  /** The month to break down, or undefined when nothing is selected. */
  monthlyExpense: MonthlyExpense | undefined;
  /** Slices in the primary currency, each expense at its year's rate. */
  converter: CurrencyConverter;
}

interface CategoryData {
  id: string;
  value: number;
  label: string;
}

export function ExpenseCategoryChart({ monthlyExpense, converter }: ExpenseCategoryChartProps) {
  const theme = useTheme();
  const currency = converter.getBaseCurrency();

  // Unmemoised: the React compiler memoises this component itself.
  const categoryData: CategoryData[] = monthlyExpense
    ? monthlyExpense
        .getCategories()
        .map(category => ({
          id: category,
          value: monthlyExpense.getCategoryTotal(converter, category),
          label: category,
        }))
        .filter(item => item.value > 0)
        .sort((a, b) => b.value - a.value) // Largest first
    : [];

  if (categoryData.length === 0) {
    return (
      <EmptyState title="No spending this month" height={300}>
        Pick another month.
      </EmptyState>
    );
  }

  const totalAmount = categoryData.reduce((sum, item) => sum + item.value, 0);

  return (
    <Box>
      <Typography variant="body2" color="text.secondary" gutterBottom>
        Total: {UIUtils.formatCurrency(totalAmount, currency)}
      </Typography>

      <Box
        sx={{
          height: 340,
        }}
      >
        <PieChart
          series={[
            {
              data: categoryData,
              valueFormatter: value => UIUtils.formatCurrency(value.value, currency),
            },
          ]}
          colors={chartColors(theme)}
          height={340}
          margin={{
            top: 20,
            bottom: 20,
            left: 20,
            right: 20,
          }}
        />
      </Box>
    </Box>
  );
}
