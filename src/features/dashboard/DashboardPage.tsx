import { ReturnText } from '@/ui/ReturnText';
import { gainColor } from '@/ui/gainColor';
import { formatReturn, formatShare } from '@/shared/NumberFormat';
import { EmptyState } from '@/ui/EmptyState';
import { PageShell } from '@/ui/PageShell';
import { UnratedCurrencyAlert } from '@/ui/UnratedCurrencyAlert';
import { chartColors } from '@/ui/chartColors';
import { Refresh as RefreshIcon } from '@mui/icons-material';
import {
  Alert,
  Box,
  Card,
  CardContent,
  Grid,
  IconButton,
  LinearProgress,
  Link,
  Skeleton,
  Stack,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import { BarChart, ChartsReferenceLine, LineChart, PieChart } from '@mui/x-charts';
import { ReactNode } from 'react';
import { Dashboard, UPCOMING_DAYS } from './DashboardService';
import { UIUtils } from '@/ui/UIUtils';
import { daysBetween } from '@/shared/DateUtils';
import { GoalStatusChip } from '@/features/wealth';

export interface DashboardPageProps {
  /** Undefined until the first load settles. */
  dashboard: Dashboard | undefined;
  /** When the oldest exchange rate behind the totals was set. */
  ratesAsOf: Date | undefined;
  isLoading: boolean;
  onRefresh: () => void;
  onOpen: (path: string) => void;
}

function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card sx={{ height: '100%' }}>
      <CardContent>
        <Stack direction="row" alignItems="baseline" justifyContent="space-between" sx={{ mb: 2 }}>
          <Typography variant="h6" component="h2">
            {title}
          </Typography>
          {action}
        </Stack>
        {children}
      </CardContent>
    </Card>
  );
}

function Figure({ label, value, color }: { label: string; value: ReactNode; color?: string }) {
  return (
    <Box>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="h6" component="p" sx={{ color }}>
        {value}
      </Typography>
    </Box>
  );
}

/** Rates older than this make every converted total suspect. */
const STALE_RATE_DAYS = 7;

/** Missing yearly or today's rates move headline figures onto an estimate, so ask for them. */
function RateGapsAlert({
  gaps,
  onOpen,
}: {
  gaps: Dashboard['rateGaps'];
  onOpen: (path: string) => void;
}) {
  if (gaps.lastYear.length === 0 && gaps.today.length === 0) return null;
  return (
    <Alert severity="info" sx={{ mb: 3 }}>
      {gaps.lastYear.length > 0 && (
        <>
          No {gaps.year} average rate for {gaps.lastYear.join(', ')}: that year is estimated.{' '}
        </>
      )}
      {gaps.today.length > 0 && (
        <>No rate for today for {gaps.today.join(', ')}: the latest yearly average stands in. </>
      )}
      <Link component="button" onClick={() => onOpen('/settings/currency')}>
        Add rates
      </Link>
    </Alert>
  );
}

function RatesAsOf({ date, onOpen }: { date: Date; onOpen: (path: string) => void }) {
  const stale = daysBetween(date, new Date()) > STALE_RATE_DAYS;
  const when = UIUtils.formatDate(date);
  return (
    <Typography
      variant="body2"
      color={stale ? 'warning.main' : 'text.secondary'}
      sx={{ mt: -1.5, mb: 2 }}
    >
      Exchange rates as of {when}
      {stale && (
        <>
          {' '}
          — over a week old.{' '}
          <Link component="button" onClick={() => onOpen('/settings/currency')}>
            Update them
          </Link>
        </>
      )}
    </Typography>
  );
}

export function DashboardPage({
  dashboard,
  ratesAsOf,
  isLoading,
  onRefresh,
  onOpen,
}: DashboardPageProps) {
  const theme = useTheme();
  const seriesColors = chartColors(theme);

  const header = (
    <Tooltip title="Refresh">
      <span>
        <IconButton onClick={onRefresh} disabled={isLoading} aria-label="Refresh">
          <RefreshIcon />
        </IconButton>
      </span>
    </Tooltip>
  );

  if (!dashboard && !isLoading) {
    return (
      <PageShell title="Dashboard" actions={header}>
        <EmptyState title="The dashboard did not load" actionLabel="Try again" onAction={onRefresh}>
          Your records are untouched. Try again, and if it keeps failing, check the browser console.
        </EmptyState>
      </PageShell>
    );
  }

  if (!dashboard) {
    return (
      <PageShell title="Dashboard" actions={header}>
        <Grid container spacing={3}>
          <Grid size={12}>
            <Skeleton variant="rounded" height={160} sx={{ borderRadius: 3 }} />
          </Grid>
          {[0, 1, 2, 3].map(index => (
            <Grid key={index} size={{ xs: 12, lg: 6 }}>
              <Skeleton variant="rounded" height={280} sx={{ borderRadius: 3 }} />
            </Grid>
          ))}
        </Grid>
      </PageShell>
    );
  }

  const { metrics } = dashboard;
  // Whole units in full for the net worth and tooltips; `short` for headline figures and axes.
  const money = (amount: number) => UIUtils.formatValue(amount, metrics.currency);
  const short = (amount: number) => UIUtils.formatCompact(amount, metrics.currency);

  return (
    <PageShell title="Dashboard" actions={header}>
      <UnratedCurrencyAlert currencies={metrics.unratedCurrencies} subject="Holdings and loans" />

      <RateGapsAlert gaps={dashboard.rateGaps} onOpen={onOpen} />

      {dashboard.overdueLoans.length > 0 && (
        <Alert severity="warning" sx={{ mb: 3 }}>
          {dashboard.overdueLoans.map((loan, index) => (
            <span key={loan.id}>
              {index > 0 && ', '}
              <Link component="button" onClick={() => onOpen(`/loans/${loan.id}`)}>
                {loan.name}
              </Link>{' '}
              has {loan.count} overdue {loan.count === 1 ? 'instalment' : 'instalments'}
            </span>
          ))}
          .
        </Alert>
      )}

      {/* Net worth: what is owned less the principal still owed, never future interest. */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="body2" color="text.secondary">
            Net worth
          </Typography>
          <Typography variant="h3" component="p" fontWeight={700} sx={{ mb: 2 }}>
            {money(metrics.totalWealth)}
          </Typography>
          {ratesAsOf && <RatesAsOf date={ratesAsOf} onOpen={onOpen} />}
          {metrics.totalReceivedAmount > 0 && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: -1.5, mb: 2 }}>
              {short(metrics.selfBuiltWealth)} built by you · {short(metrics.totalReceivedAmount)}{' '}
              received as gifts or inheritance
            </Typography>
          )}
          <Grid container spacing={3}>
            <Grid size={{ xs: 6, md: 3 }}>
              <Figure label="Assets" value={short(metrics.totalAssetValue)} />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Figure label="Loans outstanding" value={short(metrics.totalLoanAmount)} />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Figure label="Invested" value={short(metrics.totalInvestedAmount)} />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <Figure
                label="Returns"
                color={gainColor(metrics.totalProfitLoss)}
                value={`${short(metrics.totalProfitLoss)} (${formatReturn(metrics.profitLossPercentage)})`}
              />
              <ReturnText variant="caption" value={metrics.portfolioIRR} suffix=" a year (XIRR)" />
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {metrics.totalAssetValue === 0 && metrics.totalLoanAmount === 0 ? (
        <EmptyState
          title="Your net worth starts with your first asset"
          actionLabel="Add an asset"
          onAction={() => onOpen('/assets')}
        >
          Add what you own on Assets and what you owe on Loans. Your net worth, allocation and
          returns appear here.
        </EmptyState>
      ) : (
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, lg: 6 }}>
            <Section title="Allocation">
              {dashboard.categories.length > 0 ? (
                <>
                  <PieChart
                    series={[
                      {
                        data: dashboard.categories,
                        innerRadius: 60,
                        valueFormatter: value => money(value.value),
                      },
                    ]}
                    colors={seriesColors}
                    height={240}
                  />
                  {dashboard.excludedFromAllocation > 0 && (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                      Leaves out {money(dashboard.excludedFromAllocation)} of holdings kept out of
                      allocation.
                    </Typography>
                  )}
                  {dashboard.drift ? (
                    <Stack spacing={1} sx={{ mt: 2 }}>
                      {dashboard.drift.rows.map(row => (
                        <Stack key={row.category} direction="row" justifyContent="space-between">
                          <Typography variant="body2">{row.category}</Typography>
                          <Typography
                            variant="body2"
                            color={row.action === 'hold' ? 'text.secondary' : 'warning.main'}
                          >
                            {formatShare(row.actualPercent)} of {formatShare(row.targetPercent)}{' '}
                            target
                          </Typography>
                        </Stack>
                      ))}
                    </Stack>
                  ) : (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                      <Link component="button" onClick={() => onOpen('/settings/allocation')}>
                        Set a target allocation
                      </Link>{' '}
                      to see how far each asset class is from it.
                    </Typography>
                  )}
                </>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  Your allocation by asset class appears once you add assets.
                </Typography>
              )}
            </Section>
          </Grid>

          <Grid size={{ xs: 12, lg: 6 }}>
            <Section title={`Due in the next ${UPCOMING_DAYS} days`}>
              {dashboard.upcoming.length > 0 ? (
                <Stack spacing={1.5}>
                  {dashboard.upcoming.slice(0, 8).map((item, index) => (
                    <Stack key={index} direction="row" spacing={2} alignItems="center">
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}
                      >
                        {UIUtils.formatDateShort(item.date)}
                      </Typography>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Link
                          component="button"
                          variant="body2"
                          onClick={() =>
                            onOpen(`/${item.kind === 'sip' ? 'assets' : 'loans'}/${item.ownerId}`)
                          }
                          sx={{ textAlign: 'left' }}
                        >
                          {item.towards}
                        </Link>
                        <Typography variant="caption" color="text.secondary" display="block">
                          {item.kind === 'sip' ? 'SIP' : 'EMI'}
                        </Typography>
                      </Box>
                      <Typography variant="body2" fontWeight={600}>
                        {UIUtils.formatCurrency(item.amount, item.currency)}
                      </Typography>
                    </Stack>
                  ))}
                  {dashboard.upcoming.length > 8 && (
                    <Typography variant="body2" color="text.secondary">
                      and {dashboard.upcoming.length - 8} more
                    </Typography>
                  )}
                </Stack>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  No SIP or EMI falls due in the next {UPCOMING_DAYS} days.
                </Typography>
              )}
            </Section>
          </Grid>

          <Grid size={{ xs: 12, lg: 6 }}>
            <Section
              title="Goals"
              action={
                <Link component="button" onClick={() => onOpen('/goals')}>
                  View all
                </Link>
              }
            >
              {dashboard.goals.length > 0 ? (
                <Stack spacing={2}>
                  {dashboard.goals.slice(0, 4).map(goal => (
                    <Box key={goal.id}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center">
                        <Typography variant="body2" fontWeight={500}>
                          {goal.name}
                        </Typography>
                        <GoalStatusChip status={goal.status} />
                      </Stack>
                      <LinearProgress
                        variant="determinate"
                        value={Math.min(goal.progressPercentage, 100)}
                        aria-label={`${goal.name}: ${Math.round(goal.progressPercentage)}% funded`}
                        sx={{ mt: 1, height: 6, borderRadius: 3 }}
                      />
                    </Box>
                  ))}
                </Stack>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  No goals yet. Set one to see whether your assets will reach it.
                </Typography>
              )}
            </Section>
          </Grid>

          <Grid size={{ xs: 12, lg: 6 }}>
            <Section
              title="Spent this month"
              action={
                <Link component="button" onClick={() => onOpen('/expenses')}>
                  View expenses
                </Link>
              }
            >
              {dashboard.spendingThisMonth ? (
                <>
                  <Typography variant="h5" component="p">
                    {UIUtils.formatCurrency(
                      dashboard.spendingThisMonth.total,
                      dashboard.spendingThisMonth.currency
                    )}
                  </Typography>
                  {dashboard.spendingThisMonth.unratedCurrencies.length > 0 && (
                    <Typography variant="caption" color="warning.main">
                      Leaves out {dashboard.spendingThisMonth.unratedCurrencies.join(', ')}: no
                      exchange rate.
                    </Typography>
                  )}
                </>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  Nothing recorded this month.
                </Typography>
              )}
            </Section>
          </Grid>

          <Grid size={{ xs: 12, lg: 6 }}>
            <Section title="Monthly investment">
              {dashboard.monthlyInvestment.length > 0 ? (
                // Scrolls rather than squeezes on a narrow screen, like the expenses chart.
                <Box sx={{ width: '100%', overflowX: 'auto' }}>
                  <Box sx={{ minWidth: dashboard.monthlyInvestment.length * 48 }}>
                    <BarChart
                      dataset={dashboard.monthlyInvestment.map(item => ({
                        month: item.month,
                        amount: item.amount,
                      }))}
                      xAxis={[{ scaleType: 'band', dataKey: 'month' }]}
                      yAxis={[{ width: 56, valueFormatter: (value: number) => short(value) }]}
                      series={[
                        {
                          dataKey: 'amount',
                          label: 'Net invested',
                          color: theme.palette.primary.main,
                          valueFormatter: value => money(value as number),
                        },
                      ]}
                      height={280}
                    >
                      {/* A month that sold more than it bought drops below zero. */}
                      <ChartsReferenceLine y={0} lineStyle={{ stroke: theme.palette.divider }} />
                      <ChartsReferenceLine
                        y={dashboard.averageMonthlyInvestment}
                        label={`Avg ${short(dashboard.averageMonthlyInvestment)}`}
                        labelAlign="start"
                        lineStyle={{ stroke: theme.palette.text.secondary, strokeDasharray: '4 4' }}
                        labelStyle={{ fill: theme.palette.text.secondary, fontSize: 12 }}
                      />
                    </BarChart>
                  </Box>
                </Box>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  Monthly buys and sells appear once you record transactions.
                </Typography>
              )}
            </Section>
          </Grid>

          <Grid size={{ xs: 12, lg: 6 }}>
            <Section title="Invested vs value">
              {dashboard.timeline.length > 0 ? (
                <LineChart
                  dataset={dashboard.timeline.map(item => ({
                    date: item.date,
                    cumulativeInvested: item.cumulativeInvested,
                    cumulativeValue: item.cumulativeValue,
                  }))}
                  xAxis={[
                    {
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
                  yAxis={[{ width: 56, valueFormatter: (value: number) => short(value) }]}
                  series={[
                    {
                      dataKey: 'cumulativeInvested',
                      // Received holdings are capital in too, or the value line jumps on that day.
                      label: metrics.totalReceivedAmount > 0 ? 'Invested + received' : 'Invested',
                      color: theme.palette.primary.main,
                      showMark: false,
                      valueFormatter: value => money(value as number),
                    },
                    {
                      dataKey: 'cumulativeValue',
                      label: 'Value',
                      color: theme.palette.success.main,
                      showMark: false,
                      valueFormatter: value => money(value as number),
                    },
                  ]}
                  height={280}
                />
              ) : (
                <Typography variant="body2" color="text.secondary">
                  Invested amount and value over time appear once you record transactions.
                </Typography>
              )}
            </Section>
          </Grid>
        </Grid>
      )}
    </PageShell>
  );
}
