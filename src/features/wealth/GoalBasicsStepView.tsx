import { formatShare, formatYears } from '@/shared/NumberFormat';
import { AmountField } from '@/ui/AmountField';
import { NumberField } from '@/ui/NumberField';
import { DateField } from '@/ui/DateField';
import { Currency, getCurrencySymbol } from '@/shared/Currency';
import { TrendingUp } from '@mui/icons-material';
import {
  Box,
  Card,
  CardContent,
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  Typography,
} from '@mui/material';
import { UIUtils } from '@/ui/UIUtils';
import { GoalDraft, GoalMetrics } from './GoalDraft';

export interface GoalBasicsStepViewProps {
  draft: GoalDraft;
  metrics: GoalMetrics;
  currencies: Currency[];
  onChange: (patch: Partial<GoalDraft>) => void;
}

export function GoalBasicsStepView({
  draft,
  metrics,
  currencies,
  onChange,
}: GoalBasicsStepViewProps) {
  const formatCurrency = (amount: number) => UIUtils.formatValue(amount, draft.currency);

  return (
    <Grid container spacing={3}>
      <Grid size={12}>
        <TextField
          autoFocus
          margin="dense"
          label="Goal Name"
          fullWidth
          variant="outlined"
          value={draft.name}
          onChange={e => onChange({ name: e.target.value })}
          required
          helperText={
            "Give your goal a meaningful name (e.g., 'House Down Payment', 'Child\u2019s Education')"
          }
        />
      </Grid>

      <Grid size={{ xs: 12, sm: 6 }}>
        <AmountField
          margin="dense"
          label="Target Amount (Today's Value)"
          variant="outlined"
          value={draft.targetAmount}
          currency={draft.currency}
          onValueChange={targetAmount => onChange({ targetAmount })}
          helperText="Enter the amount you need in today's purchasing power"
        />
      </Grid>

      <Grid size={{ xs: 12, sm: 6 }}>
        <FormControl fullWidth variant="outlined" margin="dense">
          <InputLabel>Currency</InputLabel>
          <Select
            value={draft.currency}
            onChange={e => onChange({ currency: e.target.value as Currency })}
            label="Currency"
          >
            {currencies.map(code => (
              <MenuItem key={code} value={code}>
                {code} - {getCurrencySymbol(code)}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Grid>

      <Grid size={{ xs: 12, sm: 6 }}>
        <DateField
          margin="dense"
          label="Target Date"
          fullWidth
          variant="outlined"
          value={draft.maturityDate}
          onValueChange={maturityDate => onChange({ maturityDate })}
          required
          helperText="When do you need this money?"
        />
      </Grid>

      <Grid size={{ xs: 12, sm: 6 }}>
        <NumberField
          margin="dense"
          label="Expected Inflation Rate (%)"
          decimals={2}
          suffix="%"
          variant="outlined"
          value={draft.inflationRate}
          onValueChange={inflationRate => onChange({ inflationRate: inflationRate ?? 0 })}
          required
          helperText="Historical average is ~6% for India"
        />
      </Grid>

      {metrics.yearsToGoal > 0 && (
        <Grid size={12}>
          <Card
            variant="outlined"
            sx={{ backgroundColor: 'info.main', color: 'info.contrastText' }}
          >
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                <TrendingUp />
                <Typography variant="h6">Inflation Impact</Typography>
              </Box>
              <Typography variant="body2" sx={{ mb: 1 }}>
                In {formatYears(metrics.yearsToGoal)}, you&apos;ll need{' '}
                <strong>{formatCurrency(metrics.inflatedTargetAmount)}</strong> to have the same
                purchasing power as {formatCurrency(draft.targetAmount)} today.
              </Typography>
              <Typography variant="caption">
                That&apos;s{' '}
                {formatShare((metrics.inflatedTargetAmount / draft.targetAmount - 1) * 100)} more
                due to inflation!
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      )}
    </Grid>
  );
}
