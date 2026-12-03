import { CardSkeletons } from '@/app/components/common/CardSkeletons';
import { PageShell } from '@/app/components/common/PageShell';
import { chartColors } from '@/app/theme/chartColors';
import { EmptyState } from '@/app/components/common/EmptyState';
import { UnratedCurrencyAlert } from '@/app/components/common/UnratedCurrencyAlert';
import { Refresh as RefreshIcon } from '@mui/icons-material';
import {
  Box,
  Card,
  CardContent,
  Grid,
  IconButton,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import { BarChart, LineChart, PieChart } from '@mui/x-charts';
import {
  AssetCategoryData,
  DashboardMetrics,
  MonthlyInvestmentData,
  TimelineData,
} from '../../../domain/services/DashboardService';
import { UIUtils } from '../../utils/UIUtils';

export interface DashboardPageProps {
  metrics: DashboardMetrics;
  monthlyInvestmentData: MonthlyInvestmentData[];
  assetCategoryData: AssetCategoryData[];
  timelineData: TimelineData[];
  isLoading: boolean;
  onRefresh?: () => void;
}

export function DashboardPage({
  metrics,
  monthlyInvestmentData,
  assetCategoryData,
  timelineData,
  isLoading,
  onRefresh,
}: DashboardPageProps) {
  const theme = useTheme();

  const formatPercentage = (percentage: number): string => {
    return `${percentage >= 0 ? '+' : ''}${percentage.toFixed(2)}%`;
  };

  const getColorBasedOnValue = (value: number) => {
    return value >= 0 ? theme.palette.success.main : theme.palette.error.main;
  };

  const seriesColors = chartColors(theme);

  return (
    <PageShell
      title="Dashboard"
      actions={
        onRefresh && (
          <Tooltip title="Refresh">
            <span>
              <IconButton onClick={onRefresh} disabled={isLoading} aria-label="Refresh">
                <RefreshIcon />
              </IconButton>
            </span>
          </Tooltip>
        )
      }
    >
      {isLoading ? (
        <Grid container spacing={3}>
          <CardSkeletons count={4} />
        </Grid>
      ) : (
        <>
          <UnratedCurrencyAlert
            currencies={metrics.unratedCurrencies}
            subject="Holdings and loans"
          />

          {/* Wealth Summary Cards */}
          <Grid container spacing={3} sx={{ mb: 4 }}>
            <Grid size={{ xs: 12, md: 6, lg: 3 }}>
              <Card>
                <CardContent>
                  <Typography color="text.secondary" gutterBottom>
                    Total Wealth
                  </Typography>
                  <Typography
                    variant="h5"
                    sx={{ color: getColorBasedOnValue(metrics.totalWealth) }}
                  >
                    {UIUtils.formatCurrency(metrics.totalWealth, metrics.currency)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Assets - Loans
                  </Typography>
                </CardContent>
              </Card>
            </Grid>

            <Grid size={{ xs: 12, md: 6, lg: 3 }}>
              <Card>
                <CardContent>
                  <Typography color="text.secondary" gutterBottom>
                    Total Asset Value
                  </Typography>
                  <Typography variant="h5">
                    {UIUtils.formatCurrency(metrics.totalAssetValue, metrics.currency)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Current market value
                  </Typography>
                </CardContent>
              </Card>
            </Grid>

            <Grid size={{ xs: 12, md: 6, lg: 3 }}>
              <Card>
                <CardContent>
                  <Typography color="text.secondary" gutterBottom>
                    Profit/Loss
                  </Typography>
                  <Typography
                    variant="h5"
                    sx={{ color: getColorBasedOnValue(metrics.totalProfitLoss) }}
                  >
                    {UIUtils.formatCurrency(metrics.totalProfitLoss, metrics.currency)}
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{ color: getColorBasedOnValue(metrics.profitLossPercentage) }}
                  >
                    {formatPercentage(metrics.profitLossPercentage)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>

            <Grid size={{ xs: 12, md: 6, lg: 3 }}>
              <Card>
                <CardContent>
                  <Typography color="text.secondary" gutterBottom>
                    Total Invested
                  </Typography>
                  <Typography variant="h5">
                    {UIUtils.formatCurrency(metrics.totalInvestedAmount, metrics.currency)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Capital deployed
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          {metrics.totalAssetValue === 0 && (
            <Box sx={{ mb: 4 }}>
              <EmptyState title="Your net worth starts with your first asset">
                Add what you own on the Assets tab and what you owe on the Loans tab. Your net
                worth, allocation and returns appear here.
              </EmptyState>
            </Box>
          )}

          {/* Charts Grid */}
          <Grid container spacing={3}>
            {/* Monthly Investment Chart */}
            <Grid size={{ xs: 12, lg: 6 }}>
              <Card>
                <CardContent>
                  <Typography variant="h6" gutterBottom>
                    Monthly Investment Flow
                  </Typography>
                  {monthlyInvestmentData.length > 0 ? (
                    <Box sx={{ height: 300, mt: 2 }}>
                      <BarChart
                        dataset={monthlyInvestmentData.map(item => ({
                          month: item.month,
                          amount: item.amount,
                        }))}
                        xAxis={[
                          {
                            scaleType: 'band',
                            dataKey: 'month',
                            label: 'Month',
                          },
                        ]}
                        series={[
                          {
                            dataKey: 'amount',
                            label: 'Investment Amount',
                            color: theme.palette.primary.main,
                            valueFormatter: value =>
                              UIUtils.formatCurrency(value as number, metrics.currency),
                          },
                        ]}
                        height={300}
                        margin={{
                          top: 20,
                          bottom: 80,
                          left: 80,
                          right: 20,
                        }}
                      />
                    </Box>
                  ) : (
                    <EmptyState title="No investments yet" height={300}>
                      Monthly buys and sells appear here once you record transactions.
                    </EmptyState>
                  )}
                </CardContent>
              </Card>
            </Grid>

            {/* Asset Category Pie Chart */}
            <Grid size={{ xs: 12, lg: 6 }}>
              <Card>
                <CardContent>
                  <Typography variant="h6" gutterBottom>
                    Asset Allocation by Category
                  </Typography>
                  {assetCategoryData.length > 0 ? (
                    <Box sx={{ height: 300, mt: 2, display: 'flex', justifyContent: 'center' }}>
                      <PieChart
                        series={[
                          {
                            data: assetCategoryData,
                            valueFormatter: value =>
                              UIUtils.formatCurrency(value.value, metrics.currency),
                          },
                        ]}
                        colors={seriesColors}
                        height={300}
                        margin={{
                          top: 20,
                          bottom: 20,
                          left: 20,
                          right: 100,
                        }}
                      />
                    </Box>
                  ) : (
                    <EmptyState title="No assets yet" height={300}>
                      Your allocation by category appears here once you add assets.
                    </EmptyState>
                  )}
                </CardContent>
              </Card>
            </Grid>

            {/* Timeline Chart */}
            <Grid size={12}>
              <Card>
                <CardContent>
                  <Typography variant="h6" gutterBottom>
                    Investment Timeline: Invested vs Asset Value
                  </Typography>
                  {timelineData.length > 0 ? (
                    <Box sx={{ height: 400, mt: 2 }}>
                      <LineChart
                        dataset={timelineData.map(item => ({
                          date: item.date,
                          cumulativeInvested: item.cumulativeInvested,
                          cumulativeValue: item.cumulativeValue,
                        }))}
                        xAxis={[
                          {
                            scaleType: 'time',
                            dataKey: 'date',
                            label: 'Date',
                          },
                        ]}
                        series={[
                          {
                            dataKey: 'cumulativeInvested',
                            label: 'Cumulative Invested',
                            color: theme.palette.primary.main,
                            valueFormatter: value =>
                              UIUtils.formatCurrency(value as number, metrics.currency),
                          },
                          {
                            dataKey: 'cumulativeValue',
                            label: 'Asset Value',
                            color: theme.palette.success.main,
                            valueFormatter: value =>
                              UIUtils.formatCurrency(value as number, metrics.currency),
                          },
                        ]}
                        height={400}
                        margin={{
                          top: 20,
                          bottom: 60,
                          left: 100,
                          right: 20,
                        }}
                      />
                    </Box>
                  ) : (
                    <EmptyState title="No history yet" height={400}>
                      Invested amount and value over time appear here once you record transactions.
                    </EmptyState>
                  )}
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          {/* Loan Information if exists */}
          {metrics.totalLoanAmount > 0 && (
            <Grid container spacing={3} sx={{ mt: 2 }}>
              <Grid size={12}>
                <Card>
                  <CardContent>
                    <Typography variant="h6" gutterBottom>
                      Outstanding Loans
                    </Typography>
                    <Typography variant="h4" color="warning.main">
                      {UIUtils.formatCurrency(metrics.totalLoanAmount, metrics.currency)}
                    </Typography>
                    <Typography variant="body2" sx={{ mt: 1 }}>
                      Outstanding principal, deducted from your net worth
                    </Typography>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>
          )}
        </>
      )}
    </PageShell>
  );
}
