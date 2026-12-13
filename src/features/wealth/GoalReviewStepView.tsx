import { LabelledFigure } from '@/ui/LabelledFigure';
import { Text } from '@/ui/Text';
import { formatRate, formatShare, formatYears } from '@/shared/NumberFormat';
import { Asset } from './Asset';
import { AccountBalance } from '@mui/icons-material';
import { Alert, Box, Card, CardContent, Grid, LinearProgress } from '@mui/material';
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
      <Text kind="title" gutterBottom>
        Goal Summary
      </Text>

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <Card variant="outlined">
            <CardContent>
              <Text kind="title" color="primary" gutterBottom>
                {draft.name}
              </Text>
              <Text kind="muted">
                Target Date: {draft.maturityDate && UIUtils.formatDateShort(draft.maturityDate)}
              </Text>
              <Text kind="muted">Years to Goal: {formatYears(metrics.yearsToGoal)}</Text>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6 }}>
          <Card variant="outlined">
            <CardContent sx={{ display: 'grid', gap: 1 }}>
              <LabelledFigure
                label="Target Amount (Today's Value)"
                value={formatCurrency(draft.targetAmount)}
              />
              <LabelledFigure
                label="Inflation-Adjusted Target"
                value={formatCurrency(metrics.inflatedTargetAmount)}
                color="warning.main"
              />
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Card variant="outlined" sx={{ mb: 2 }}>
        <CardContent>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
            <AccountBalance color="primary" />
            <Text kind="title">Progress Analysis</Text>
          </Box>

          <Box sx={{ mb: 2 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
              <Text>Current Progress</Text>
              <Text sx={{ fontWeight: 'medium' }}>{formatShare(metrics.progressPercentage)}</Text>
            </Box>
            <LinearProgress
              variant="determinate"
              value={metrics.progressPercentage}
              sx={{ height: 8, borderRadius: 1 }}
            />
          </Box>

          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 4 }}>
              <LabelledFigure
                label="Current Allocated Value"
                value={formatCurrency(metrics.totalAllocatedValue)}
                color="primary"
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 4 }}>
              <LabelledFigure
                label="Remaining Needed"
                value={formatCurrency(
                  Math.max(0, metrics.inflatedTargetAmount - metrics.totalAllocatedValue)
                )}
                color="warning.main"
              />
            </Grid>

            <Grid size={{ xs: 12, sm: 4 }}>
              <LabelledFigure
                label="Suggested Monthly SIP"
                value={formatCurrency(metrics.monthlyRequiredSIP)}
                color="success.main"
              />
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
              <Text>
                Saving about <strong>{formatCurrency(metrics.monthlyRequiredSIP)}</strong> a month
                closes the gap by the target date,{' '}
                {metrics.assumedReturn > 0
                  ? `growing at ${formatRate(metrics.assumedReturn)} a year, the return these assets have made so far.`
                  : 'with no growth assumed, since these assets have no return to go on yet.'}
              </Text>
            </Alert>
          )}

          {metrics.drifts.length > 0 && (
            <Text kind="muted" sx={{ mt: 2 }}>
              Assumes exchange rates keep moving as they have:{' '}
              {metrics.drifts.map(describeDrift).join('; ')}.
            </Text>
          )}
        </CardContent>
      </Card>

      <Text kind="title" gutterBottom sx={{ mt: 3 }}>
        Asset Allocation Breakdown
      </Text>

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
                  <Text sx={{ fontWeight: 'medium' }}>{asset.name}</Text>
                  <Text kind="muted">{formatShare(allocation.percentage)} of asset value</Text>
                </Box>
                <Box sx={{ textAlign: 'right' }}>
                  <Text sx={{ fontWeight: 'medium' }}>{formatCurrency(allocatedValue)}</Text>
                  <Text kind="muted">of {formatCurrency(assetValue)}</Text>
                </Box>
              </Box>
            </CardContent>
          </Card>
        );
      })}
    </Box>
  );
}
