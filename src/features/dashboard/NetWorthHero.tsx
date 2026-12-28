import { formatReturn } from '@/shared/NumberFormat';
import { gainColor } from '@/ui/gainColor';
import { StatStrip } from '@/ui/StatRow';
import { Text } from '@/ui/Text';
import { UIUtils } from '@/ui/UIUtils';
import { Box } from '@mui/material';
import { ReactNode } from 'react';
import { TimelineData } from '@/features/wealth';
import { DashboardMetrics } from './DashboardService';
import { reliefLine } from './relief';

const WIDTH = 1000;
const HEIGHT = 200;

/** The asset value history as a relief line, edge to edge behind the figure strip. */
function Relief({ timeline }: { timeline: TimelineData[] }) {
  const line = reliefLine(
    timeline.map(point => point.cumulativeValue),
    WIDTH,
    HEIGHT
  );
  if (!line) return null;
  return (
    <Box
      component="svg"
      aria-hidden
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      sx={{
        position: 'absolute',
        zIndex: -1,
        // Runs on under the glass strip below.
        bottom: -64,
        left: '50%',
        width: '100cqw',
        height: { xs: 176, md: 272 },
        transform: 'translateX(-50%)',
        overflow: 'visible',
        color: 'primary.main',
      }}
    >
      <defs>
        <linearGradient id="relief" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="currentColor" stopOpacity="0.28" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line}V${HEIGHT}H0Z`} fill="url(#relief)" />
      <path
        d={line}
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
      />
    </Box>
  );
}

export interface NetWorthHeroProps {
  metrics: DashboardMetrics;
  timeline: TimelineData[];
  /** Notes on the figure, such as the age of its exchange rates. */
  children?: ReactNode;
}

/** Net worth: what is owned less the principal still owed, never future interest. */
export function NetWorthHero({ metrics, timeline, children }: NetWorthHeroProps) {
  const short = (amount: number) => UIUtils.formatCompact(amount, metrics.currency);
  const gain = gainColor(metrics.totalProfitLoss);

  return (
    <Box sx={{ isolation: 'isolate', mb: { xs: 3, lg: 4 } }}>
      <Text kind="muted">Net worth</Text>
      <Text kind="display" component="p" sx={{ mb: 1, overflowWrap: 'anywhere' }}>
        {UIUtils.formatValue(metrics.totalWealth, metrics.currency)}
      </Text>
      {children}
      {metrics.totalReceivedAmount > 0 && (
        <Text kind="muted">
          {short(metrics.selfBuiltWealth)} built by you, {short(metrics.totalReceivedAmount)}{' '}
          received as gifts or inheritance
        </Text>
      )}
      {/* The relief shows in this gap. It is asset value beside a net worth, so it says so, at the
          top left: the corner a growing line leaves empty. */}
      <Box sx={{ position: 'relative', height: timeline.length > 1 ? { xs: 112, md: 128 } : 16 }}>
        <Relief timeline={timeline} />
        {timeline.length > 1 && (
          <Text kind="hint">Asset value since {UIUtils.formatDate(timeline[0].date)}</Text>
        )}
      </Box>
      <StatStrip
        stats={[
          { label: 'Assets', value: short(metrics.totalAssetValue) },
          { label: 'Loans outstanding', value: short(metrics.totalLoanAmount) },
          { label: 'Invested', value: short(metrics.totalInvestedAmount) },
          {
            label: 'Returns',
            color: gain,
            value: short(metrics.totalProfitLoss),
            sub: `${formatReturn(metrics.profitLossPercentage)} overall`,
          },
          {
            label: 'XIRR',
            color: gainColor(metrics.portfolioIRR),
            value: formatReturn(metrics.portfolioIRR),
            sub: 'a year',
          },
        ]}
      />
    </Box>
  );
}
