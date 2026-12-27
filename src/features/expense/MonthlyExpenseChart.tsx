import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { EmptyState } from '@/ui/EmptyState';
import { chartColors, X_AXIS_HEIGHT } from '@/ui/chartColors';
import { alpha, Box, useTheme } from '@mui/material';
import {
  BarPlot,
  ChartDataProvider,
  ChartsLegend,
  ChartsSurface,
  ChartsTooltip,
  ChartsXAxis,
  ChartsYAxis,
  LinePlot,
} from '@mui/x-charts';
import React from 'react';
import { MonthlyExpense } from './MonthlyExpense';
import { UIUtils } from '@/ui/UIUtils';

export interface ExpenseChartProps {
  monthlyExpenses: MonthlyExpense[];
  /** Totals every month in the primary currency, each expense at its year's rate. */
  converter: CurrencyConverter;
}

const ESSENTIAL_KEY = 'essential';
const NON_ESSENTIAL_KEY = 'nonEssential';
const AVERAGE_KEY = 'average';

export function ExpenseChart({ monthlyExpenses, converter }: ExpenseChartProps) {
  const theme = useTheme();
  const currency = converter.getBaseCurrency();

  const chartData = React.useMemo(() => {
    const months = Array.from(new Set(monthlyExpenses.map(expense => monthLabel(expense.month))))
      .sort()
      .slice(-12);

    // The average spans every month on record, not just the twelve shown.
    const monthlyTotals = monthlyExpenses.map(monthData => monthData.getTotalAmount(converter));
    const average = monthlyTotals.length
      ? monthlyTotals.reduce((sum, amount) => sum + amount, 0) / monthlyTotals.length
      : 0;

    return months.map(month => {
      const monthData = monthlyExpenses.find(expense => monthLabel(expense.month) === month);
      return {
        month,
        [ESSENTIAL_KEY]: monthData?.getEssentialAmount(converter) ?? 0,
        [NON_ESSENTIAL_KEY]: monthData?.getNonEssentialAmount(converter) ?? 0,
        [AVERAGE_KEY]: average,
      };
    });
  }, [monthlyExpenses, converter]);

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
    <Box sx={{ width: '100%' }}>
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
            height: X_AXIS_HEIGHT,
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
        height={340}
      >
        {/* The legend is HTML, outside the scrolling bars, so a narrow screen shows all of it. */}
        <ChartsLegend />
        {/* Scrolls rather than squeezes on a narrow screen: twelve bars need ~64px each. */}
        <Box sx={{ overflowX: 'auto' }}>
          <Box sx={{ minWidth: chartData.length * 64, height: 340 }}>
            <ChartsSurface>
              <BarPlot />
              <LinePlot />
              <ChartsXAxis />
              <ChartsYAxis />
            </ChartsSurface>
          </Box>
        </Box>
        <ChartsTooltip trigger="axis" />
      </ChartDataProvider>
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
  return new Date(month + '-01').toLocaleDateString(undefined, {
    timeZone: 'UTC',
    month: 'short',
    // A full year: "Dec 26" read as the 26th of December.
    year: 'numeric',
  });
}
