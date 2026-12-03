import { EmptyState } from '@/app/components/common/EmptyState';
import { chartColors } from '@/app/theme/chartColors';
import { Box, Typography, useTheme } from '@mui/material';
import { PieChart } from '@mui/x-charts';
import React from 'react';
import { MonthlyExpense } from '../../../domain/entities/expenses/MonthlyExpense';
import { Currency } from '../../../domain/entities/shared/Currency';
import { UIUtils } from '../../utils/UIUtils';

export interface ExpenseCategoryChartProps {
  /** The month to break down, or undefined when nothing is selected. */
  monthlyExpense: MonthlyExpense | undefined;
  /**
   * The one currency to slice. A pie needs its slices to share a unit, and
   * expenses are never converted, so the currency is chosen by the caller rather
   * than blended from several.
   */
  currency: Currency;
}

interface CategoryData {
  id: string;
  value: number;
  label: string;
}

export function ExpenseCategoryChart({ monthlyExpense, currency }: ExpenseCategoryChartProps) {
  const theme = useTheme();

  const categoryData = React.useMemo((): CategoryData[] => {
    if (!monthlyExpense) return [];

    return monthlyExpense
      .getCategories(currency)
      .map(category => ({
        id: category,
        value: monthlyExpense.getCategoryTotal(currency, category),
        label: category,
      }))
      .filter(item => item.value > 0)
      .sort((a, b) => b.value - a.value); // Sort by amount descending
  }, [monthlyExpense, currency]);

  if (categoryData.length === 0) {
    return (
      <EmptyState title={`No ${currency} spending this month`} height={300}>
        Pick another month, or add an expense in {currency}.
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
