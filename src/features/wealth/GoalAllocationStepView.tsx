import { NumberField } from '@/ui/NumberField';
import { Asset } from './Asset';
import { Currency } from '@/shared/Currency';
import { Add, Delete } from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Card,
  FormControl,
  IconButton,
  InputLabel,
  LinearProgress,
  MenuItem,
  Select,
  Typography,
} from '@mui/material';
import { UIUtils } from '@/ui/UIUtils';
import { GoalDraft, GoalMetrics } from './GoalDraft';

export interface GoalAllocationStepViewProps {
  allocations: GoalDraft['allocations'];
  metrics: GoalMetrics;
  currency: Currency;
  availableAssets: Asset[];
  /** An asset's value on the goal's maturity date, in the goal's currency. */
  valueAtMaturity: (asset: Asset) => number;
  onChange: (allocations: GoalDraft['allocations']) => void;
}

export function GoalAllocationStepView({
  allocations,
  metrics,
  currency,
  availableAssets,
  valueAtMaturity,
  onChange,
}: GoalAllocationStepViewProps) {
  const { inflatedTargetAmount: target, totalAllocatedValue: total } = metrics;
  const formatCurrency = (amount: number) => UIUtils.formatValue(amount, currency);
  const update = (index: number, patch: Partial<GoalDraft['allocations'][number]>) =>
    onChange(allocations.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h6">Allocate Your Assets</Typography>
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
          <Typography variant="body2">
            <strong>Goal:</strong> Allocate specific amounts from your assets to reach{' '}
            <strong>{formatCurrency(target)}</strong> (inflation-adjusted target). You don&apos;t
            need to allocate 100% of any asset - just enough to meet your goal.
          </Typography>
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

        return (
          <Card key={index} variant="outlined" sx={{ mb: 2, p: 2 }}>
            <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}>
              <FormControl sx={{ minWidth: 200 }} size="small">
                <InputLabel>Asset</InputLabel>
                <Select
                  value={allocation.assetId}
                  onChange={e => update(index, { assetId: Number(e.target.value) })}
                  label="Asset"
                >
                  <MenuItem value={0}>
                    <em>Select an asset</em>
                  </MenuItem>
                  {availableAssets.map(asset => (
                    <MenuItem key={asset.id} value={asset.id}>
                      {asset.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>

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
                  <Typography variant="body2" color="text.secondary">
                    Value at maturity: {formatCurrency(assetValue)}
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 'medium' }}>
                    Allocated: {formatCurrency(allocatedValue)}
                  </Typography>
                  {allocation.percentage > 100 && (
                    <Typography variant="caption" color="error.main">
                      ⚠️ Cannot allocate more than 100%
                    </Typography>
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
          <Typography variant="body2">Total Allocated Amount</Typography>
          <Typography
            variant="body2"
            color={total >= target ? 'success.main' : 'primary.main'}
            sx={{ fontWeight: 'medium' }}
          >
            {formatCurrency(total)}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
          <Typography variant="body2">Target Amount (Inflated)</Typography>
          <Typography variant="body2" color="warning.main" sx={{ fontWeight: 'medium' }}>
            {formatCurrency(target)}
          </Typography>
        </Box>
        <LinearProgress
          variant="determinate"
          value={Math.min((total / target) * 100, 100)}
          color={total >= target ? 'success' : 'primary'}
          sx={{ height: 8, borderRadius: 1 }}
        />
        <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
          {total >= target
            ? '✅ Goal fully funded!'
            : `Need ${formatCurrency(target - total)} more`}
        </Typography>
      </Box>
    </Box>
  );
}
