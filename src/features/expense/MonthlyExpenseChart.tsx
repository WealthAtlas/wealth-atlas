import { Currency } from '@/shared/Currency';
import { EmptyState } from '@/ui/EmptyState';
import { chartColors } from '@/ui/chartColors';
import { alpha, Box, useTheme } from '@mui/material';
import {
  BarPlot,
  ChartDataProvider,
  ChartsLegend,
  ChartsSurface,
  ChartsTooltip,
  ChartsWrapper,
  ChartsXAxis,
  ChartsYAxis,
  LinePlot,
} from '@mui/x-charts';
import React from 'react';
import { MonthlyExpense } from './MonthlyExpense';
import { UIUtils } from '@/ui/UIUtils';

export interface ExpenseChartProps {
  monthlyExpenses: MonthlyExpense[];
  /**
   * The one currency this chart covers. Expenses are never converted, so the
   * caller renders a chart per currency rather than stacking them together —
   * a stack per currency in one chart made a month impossible to read.
   *
   * A month with no spending in this currency is a real zero, not a gap, so
   * every month on record still gets a bar.
   */
  currency: Currency;
}

const ESSENTIAL_KEY = 'essential';
const NON_ESSENTIAL_KEY = 'nonEssential';
const AVERAGE_KEY = 'average';

export function ExpenseChart({ monthlyExpenses, currency }: ExpenseChartProps) {
  const theme = useTheme();

  const chartData = React.useMemo(() => {
    const months = Array.from(new Set(monthlyExpenses.map(expense => monthLabel(expense.month))))
      .sort()
      .slice(-12);

    // The average spans every month on record, not just the twelve shown.
    const monthlyTotals = monthlyExpenses.map(monthData => monthData.getTotalAmount(currency));
    const average = monthlyTotals.length
      ? monthlyTotals.reduce((sum, amount) => sum + amount, 0) / monthlyTotals.length
      : 0;

    return months.map(month => {
      const monthData = monthlyExpenses.find(expense => monthLabel(expense.month) === month);
      return {
        month,
        [ESSENTIAL_KEY]: monthData?.getEssentialAmount(currency) ?? 0,
        [NON_ESSENTIAL_KEY]: monthData?.getNonEssentialAmount(currency) ?? 0,
        [AVERAGE_KEY]: average,
      };
    });
  }, [monthlyExpenses, currency]);

  if (chartData.length === 0) {
    return (
      <EmptyState title="No spending yet" height={300}>
        Monthly totals appear here once you add expenses.
      </EmptyState>
    );
  }

  const [essentialColor, , averageColor] = chartColors(theme);
  const money = (value: number | null) =>
    value === null ? '' : UIUtils.formatCurrency(value, currency);

  return (
    // Scrolls rather than squeezes on a narrow screen: twelve bars need ~64px each.
    <Box sx={{ width: '100%', overflowX: 'auto' }}>
      <Box sx={{ minWidth: chartData.length * 64 }}>
        <ChartDataProvider
          dataset={chartData}
          series={[
            {
              type: 'bar',
              dataKey: ESSENTIAL_KEY,
              label: 'Essential',
              stack: 'total',
              color: essentialColor,
              valueFormatter: money,
            },
            {
              type: 'bar',
              dataKey: NON_ESSENTIAL_KEY,
              label: 'Non-essential',
              stack: 'total',
              color: alpha(essentialColor, 0.45),
              valueFormatter: money,
            },
            {
              type: 'line',
              dataKey: AVERAGE_KEY,
              label: 'Monthly average',
              color: averageColor,
              valueFormatter: money,
            },
          ]}
          xAxis={[
            {
              scaleType: 'band',
              dataKey: 'month',
              valueFormatter: formatMonthLabel,
              categoryGapRatio: 0.3,
            },
          ]}
          yAxis={[
            {
              width: 56,
              valueFormatter: (value: number) => UIUtils.formatCompact(value, currency),
            },
          ]}
          height={380}
        >
          {/* The legend is HTML since x-charts 8.11, so it sits outside the SVG surface. */}
          <ChartsWrapper>
            <ChartsLegend />
            <ChartsSurface>
              <BarPlot />
              <LinePlot />
              <ChartsXAxis />
              <ChartsYAxis />
            </ChartsSurface>
            <ChartsTooltip trigger="axis" />
          </ChartsWrapper>
        </ChartDataProvider>
      </Box>
    </Box>
  );
}

function monthLabel(month: Date): string {
  return new Date(month).toLocaleDateString('en-CA', {
    year: 'numeric',
    month: '2-digit',
    timeZone: 'UTC',
  });
}

function formatMonthLabel(month: string): string {
  return new Date(month + '-01').toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    // A full year: "Dec 26" read as the 26th of December.
    year: 'numeric',
  });
}
