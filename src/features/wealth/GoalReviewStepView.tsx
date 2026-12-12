import { formatRate, formatShare, formatYears } from '@/shared/NumberFormat';
import { Asset } from './Asset';
import { AccountBalance } from '@mui/icons-material';
import { Alert, Box, Card, CardContent, Grid, LinearProgress, Typography } from '@mui/material';
import { UIUtils } from '@/ui/UIUtils';
import { GoalDraft, GoalMetrics } from './GoalDraft';
import { describeDrift } from './GoalService';
import { UnratedCurrencyAlert } from '@/ui/UnratedCurrencyAlert';

export interface GoalReviewStepViewProps {
  draft: GoalDraft;
  metrics: GoalMetrics;
  availableAssets: Asset[];
  /** An asset's value on the target date, in the goal's currency. */
  valueAtMaturity: (asset: Asset) => number;
}

export function GoalReviewStepView({
  draft,
  metrics,
  availableAssets,
  valueAtMaturity,
}: GoalReviewStepViewProps) {
  const formatCurrency = (amount: number) => UIUtils.formatValue(amount, draft.currency);

  return (
    <Box>
      <UnratedCurrencyAlert currencies={metrics.unratedCurrencies} subject="Assets" />
      <Typography variant="h6" gutterBottom>
        Goal Summary
      </Typography>

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <Card variant="outlined">
            <CardContent>
              <Typography variant="h6" color="primary" gutterBottom>
                {draft.name}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Target Date: {draft.maturityDate && UIUtils.formatDateShort(draft.maturityDate)}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Years to Goal: {formatYears(metrics.yearsToGoal)}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6 }}>
          <Card variant="outlined">
            <CardContent>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                Target Amount (Today&apos;s Value)
              </Typography>
              <Typography variant="h6">{formatCurrency(draft.targetAmount)}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                Inflation-Adjusted Target
              </Typography>
              <Typography variant="h6" color="warning.main">
                {formatCurrency(metrics.inflatedTargetAmount)}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Card variant="outlined" sx={{ mb: 2 }}>
        <CardContent>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
            <AccountBalance color="primary" />
            <Typography variant="h6">Progress Analysis</Typography>
          </Box>

          <Box sx={{ mb: 2 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
              <Typography variant="body2">Current Progress</Typography>
              <Typography variant="body2" sx={{ fontWeight: 'medium' }}>
                {formatShare(metrics.progressPercentage)}
              </Typography>
            </Box>
            <LinearProgress
              variant="determinate"
              value={metrics.progressPercentage}
              sx={{ height: 8, borderRadius: 1 }}
            />
          </Box>

          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 4 }}>
              <Typography variant="body2" color="text.secondary">
                Current Allocated Value
              </Typography>
              <Typography variant="h6" color="primary">
                {formatCurrency(metrics.totalAllocatedValue)}
              </Typography>
            </Grid>

            <Grid size={{ xs: 12, sm: 4 }}>
              <Typography variant="body2" color="text.secondary">
                Remaining Needed
              </Typography>
              <Typography variant="h6" color="warning.main">
                {formatCurrency(
                  Math.max(0, metrics.inflatedTargetAmount - metrics.totalAllocatedValue)
                )}
              </Typography>
            </Grid>

            <Grid size={{ xs: 12, sm: 4 }}>
              <Typography variant="body2" color="text.secondary">
                Suggested Monthly SIP
              </Typography>
              <Typography variant="h6" color="success.main">
                {formatCurrency(metrics.monthlyRequiredSIP)}
              </Typography>
            </Grid>
          </Grid>

          {metrics.progressPercentage >= 100 && (
            <Alert severity="success" sx={{ mt: 2 }}>
              <strong>Congratulations!</strong> Your current allocations exceed your
              inflation-adjusted target!
            </Alert>
          )}

          {metrics.monthlyRequiredSIP > 0 && (
            <Alert severity="info" sx={{ mt: 2 }}>
              <Typography variant="body2">
                Saving about <strong>{formatCurrency(metrics.monthlyRequiredSIP)}</strong> a month
                closes the gap by the target date,{' '}
                {metrics.assumedReturn > 0
                  ? `growing at ${formatRate(metrics.assumedReturn)} a year, the return these assets have made so far.`
                  : 'with no growth assumed, since these assets have no return to go on yet.'}
              </Typography>
            </Alert>
          )}

          {metrics.drifts.length > 0 && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
              Assumes exchange rates keep moving as they have:{' '}
              {metrics.drifts.map(describeDrift).join('; ')}.
            </Typography>
          )}
        </CardContent>
      </Card>

      <Typography variant="h6" gutterBottom sx={{ mt: 3 }}>
        Asset Allocation Breakdown
      </Typography>

      {draft.allocations.map((allocation, index) => {
        const asset = availableAssets.find(a => a.id === allocation.assetId);
        if (!asset) return null;

        const assetValue = valueAtMaturity(asset);
        const allocatedValue = (assetValue * allocation.percentage) / 100;

        return (
          <Card key={index} variant="outlined" sx={{ mb: 1 }}>
            <CardContent sx={{ py: 1.5 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Box>
                  <Typography variant="body1" sx={{ fontWeight: 'medium' }}>
                    {asset.name}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {formatShare(allocation.percentage)} of asset value
                  </Typography>
                </Box>
                <Box sx={{ textAlign: 'right' }}>
                  <Typography variant="body1" sx={{ fontWeight: 'medium' }}>
                    {formatCurrency(allocatedValue)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    of {formatCurrency(assetValue)}
                  </Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        );
      })}
    </Box>
  );
}
