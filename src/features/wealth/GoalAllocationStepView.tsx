import { Text } from '@/ui/Text';
import { NumberField } from '@/ui/NumberField';
import { Asset } from './Asset';
import { Currency } from '@/shared/Currency';
import { Add, Delete } from '@mui/icons-material';
import { Alert, Box, Button, Card, IconButton, LinearProgress } from '@mui/material';
import { SelectField } from '@/ui/SelectField';
import { UIUtils } from '@/ui/UIUtils';
import { formatShare } from '@/shared/NumberFormat';
import { GoalDraft, GoalMetrics } from './GoalDraft';
import { describeShares, GoalShare, totalShare } from './GoalService';

export interface GoalAllocationStepViewProps {
  allocations: GoalDraft['allocations'];
  metrics: GoalMetrics;
  currency: Currency;
  availableAssets: Asset[];
  /** An asset's value on the goal's maturity date, in the goal's currency. */
  valueAtMaturity: (asset: Asset) => number;
  /** Each asset's shares in the other goals, valued today in the goal's currency. */
  otherShares: Map<number, GoalShare[]>;
  onChange: (allocations: GoalDraft['allocations']) => void;
}

export function GoalAllocationStepView({
  allocations,
  metrics,
  currency,
  availableAssets,
  valueAtMaturity,
  otherShares,
  onChange,
}: GoalAllocationStepViewProps) {
  const { inflatedTargetAmount: target, totalAllocatedValue: total } = metrics;
  const formatCurrency = (amount: number) => UIUtils.formatValue(amount, currency);
  const update = (index: number, patch: Partial<GoalDraft['allocations'][number]>) =>
    onChange(allocations.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Text kind="title">Allocate Your Assets</Text>
        <Button
          startIcon={<Add />}
          onClick={() => onChange([...allocations, { assetId: 0, percentage: 0 }])}
          variant="outlined"
        >
          Add Asset
        </Button>
      </Box>

      {target > 0 && (
        <Alert severity="info" sx={{ mb: 2 }}>
          <Text>
            <strong>Goal:</strong> Allocate specific amounts from your assets to reach{' '}
            <strong>{formatCurrency(target)}</strong> (inflation-adjusted target). You don&apos;t
            need to allocate 100% of any asset - just enough to meet your goal.
          </Text>
        </Alert>
      )}

      {allocations.length === 0 && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Add assets to see how your current portfolio contributes to this goal.
        </Alert>
      )}

      {allocations.map((allocation, index) => {
        const asset = availableAssets.find(a => a.id === allocation.assetId);
        const assetValue = asset ? valueAtMaturity(asset) : 0;
        const allocatedValue = (assetValue * allocation.percentage) / 100;
        const shares = otherShares.get(allocation.assetId) ?? [];
        const total = totalShare(allocation.percentage, shares);

        return (
          <Card key={index} variant="outlined" sx={{ mb: 2, p: 2 }}>
            <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}>
              <SelectField
                label="Asset"
                value={allocation.assetId}
                onValueChange={assetId => update(index, { assetId })}
                options={[
                  { value: 0, label: <em>Select an asset</em> },
                  ...availableAssets.map(asset => {
                    const others = otherShares.get(asset.id!);
                    return {
                      value: asset.id!,
                      label: (
                        <Box>
                          {asset.name}
                          {others && (
                            <Text kind="hint" display="block">
                              Also in {describeShares(others)}
                            </Text>
                          )}
                        </Box>
                      ),
                    };
                  }),
                ]}
                // The closed field shows the name; the row below says who else uses it.
                slotProps={{
                  select: {
                    renderValue: value =>
                      availableAssets.find(candidate => candidate.id === value)?.name ?? (
                        <em>Select an asset</em>
                      ),
                  },
                }}
                fullWidth={false}
                sx={{ minWidth: 200 }}
              />

              <NumberField
                label="Allocation %"
                decimals={2}
                suffix="%"
                value={allocation.percentage}
                onValueChange={percentage => update(index, { percentage: percentage ?? 0 })}
                fullWidth={false}
                sx={{ width: 140 }}
                size="small"
                helperText="% of asset value"
              />

              {asset && (
                <Box sx={{ flex: 1, minWidth: 200 }}>
                  <Text kind="muted">Value at maturity: {formatCurrency(assetValue)}</Text>
                  <Text sx={{ fontWeight: 'medium' }}>
                    Allocated: {formatCurrency(allocatedValue)}
                  </Text>
                  {shares.length > 0 && (
                    <Text
                      kind="hint"
                      display="block"
                      color={total > 100 ? 'warning.main' : undefined}
                    >
                      Also in {describeShares(shares, formatCurrency)}
                      {total > 100 &&
                        `. ${formatShare(total)} across goals, more than this asset is worth`}
                    </Text>
                  )}
                  {allocation.percentage > 100 && (
                    <Text kind="hint" color="error.main">
                      ⚠️ Cannot allocate more than 100%
                    </Text>
                  )}
                </Box>
              )}

              <IconButton
                aria-label="Remove this allocation"
                onClick={() => onChange(allocations.filter((_, i) => i !== index))}
                size="small"
              >
                <Delete />
              </IconButton>
            </Box>
          </Card>
        );
      })}

      <Box sx={{ mt: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
          <Text>Total Allocated Amount</Text>
          <Text
            color={total >= target ? 'success.main' : 'primary.main'}
            sx={{ fontWeight: 'medium' }}
          >
            {formatCurrency(total)}
          </Text>
        </Box>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
          <Text>Target Amount (Inflated)</Text>
          <Text color="warning.main" sx={{ fontWeight: 'medium' }}>
            {formatCurrency(target)}
          </Text>
        </Box>
        <LinearProgress
          variant="determinate"
          value={Math.min((total / target) * 100, 100)}
          color={total >= target ? 'success' : 'primary'}
          sx={{ height: 8, borderRadius: 1 }}
        />
        <Text kind="hint" sx={{ mt: 1, display: 'block' }}>
          {total >= target
            ? '✅ Goal fully funded!'
            : `Need ${formatCurrency(target - total)} more`}
        </Text>
      </Box>
    </Box>
  );
}
