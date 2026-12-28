import { Currency } from '@/shared/Currency';
import { X_AXIS_HEIGHT } from '@/ui/chartColors';
import { UIUtils } from '@/ui/UIUtils';
import { useTheme } from '@mui/material';
import { BarChart, ChartsReferenceLine, LineChart } from '@mui/x-charts';
import { MonthlyInvestmentData, TimelineData } from './InvestmentTimeline';

export interface InvestedValueChartProps {
  timeline: TimelineData[];
  currency: Currency;
  hasReceived: boolean;
}

/** Cost of what was held against its value, month by month: one asset or the whole portfolio. */
export function InvestedValueChart({ timeline, currency, hasReceived }: InvestedValueChartProps) {
  const theme = useTheme();
  const money = (value: number | null) => UIUtils.formatValue(value ?? undefined, currency);
  return (
    <LineChart
      dataset={timeline.map(item => ({
        date: item.date,
        cumulativeInvested: item.cumulativeInvested,
        cumulativeValue: item.cumulativeValue,
      }))}
      xAxis={[
        {
          height: X_AXIS_HEIGHT,
          scaleType: 'time',
          dataKey: 'date',
          valueFormatter: (date: Date) =>
            date.toLocaleDateString(undefined, {
              month: 'short',
              year: 'numeric',
              timeZone: 'UTC',
            }),
        },
      ]}
      yAxis={[
        { width: 56, valueFormatter: (value: number) => UIUtils.formatCompact(value, currency) },
      ]}
      series={[
        {
          dataKey: 'cumulativeInvested',
          // Received holdings are capital in too, or the value line jumps on that day.
          label: hasReceived ? 'Invested + received' : 'Invested',
          color: theme.palette.primary.main,
          showMark: false,
          valueFormatter: money,
        },
        {
          dataKey: 'cumulativeValue',
          label: 'Value',
          color: theme.palette.success.main,
          showMark: false,
          valueFormatter: money,
        },
      ]}
      height={280}
    />
  );
}

export interface MonthlyInvestmentChartProps {
  months: MonthlyInvestmentData[];
  average: number;
  currency: Currency;
  /** The side the amounts are on: the one in view when the chart scrolls. */
  axisSide?: 'left' | 'right';
}

/** Net invested each month, with the average as a dashed line. */
export function MonthlyInvestmentChart({
  months,
  average,
  currency,
  axisSide = 'left',
}: MonthlyInvestmentChartProps) {
  const theme = useTheme();
  const short = (value: number) => UIUtils.formatCompact(value, currency);
  return (
    <BarChart
      dataset={months.map(item => ({ month: item.month, amount: item.amount }))}
      xAxis={[{ height: X_AXIS_HEIGHT, scaleType: 'band', dataKey: 'month' }]}
      yAxis={[{ width: 56, position: axisSide, valueFormatter: short }]}
      series={[
        {
          dataKey: 'amount',
          label: 'Net invested',
          color: theme.palette.primary.main,
          valueFormatter: value => UIUtils.formatValue(value ?? undefined, currency),
        },
      ]}
      // Centred over the whole width, so it would be out of view in a scrolling chart.
      hideLegend={axisSide === 'right'}
      height={280}
    >
      {/* A month that sold more than it bought drops below zero. */}
      <ChartsReferenceLine y={0} lineStyle={{ stroke: theme.palette.divider }} />
      <ChartsReferenceLine
        y={average}
        label={`Avg ${short(average)}`}
        labelAlign={axisSide === 'left' ? 'start' : 'end'}
        lineStyle={{ stroke: theme.palette.text.secondary, strokeDasharray: '4 4' }}
        labelStyle={{ fill: theme.palette.text.secondary, fontSize: 12 }}
      />
    </BarChart>
  );
}
