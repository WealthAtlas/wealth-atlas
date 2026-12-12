import { formatRate, formatShare, formatYears } from '@/shared/NumberFormat';
import { UIUtils } from '@/ui/UIUtils';
import { Goal } from './Goal';
import { GoalProgress, GoalStatus, describeDrift } from './GoalService';
import { Delete, Edit } from '@mui/icons-material';
import {
  Box,
  Card,
  CardContent,
  CardHeader,
  Chip,
  ChipProps,
  Grid,
  IconButton,
  LinearProgress,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';

const STATUS: Record<GoalStatus, { label: string; color: ChipProps['color'] }> = {
  achieved: { label: 'Achieved', color: 'success' },
  'on-track': { label: 'On track', color: 'primary' },
  short: { label: 'Short', color: 'warning' },
  'past-due': { label: 'Past due', color: 'error' },
};

export function GoalStatusChip({ status }: { status: GoalStatus }) {
  return <Chip size="small" color={STATUS[status].color} label={STATUS[status].label} />;
}

export interface GoalViewProps {
  goal: Goal;
  /** Every amount in it is in the goal's currency; the assets funding it are converted. */
  progress: GoalProgress;
  onEdit: () => void;
  onDelete: () => void;
}

/** One goal: where it is projected to land against what it will cost by then. */
export function GoalView({ goal, progress, onEdit, onDelete }: GoalViewProps) {
  const money = (amount: number) => UIUtils.formatValue(amount, progress.currency);
  const status = STATUS[progress.status];
  const years = progress.yearsToMaturity;

  return (
    <Card sx={{ height: '100%' }}>
      <CardHeader
        title={goal.name}
        slotProps={{ title: { variant: 'h6', component: 'h2' } }}
        subheader={
          years > 0
            ? `By ${UIUtils.formatDate(goal.maturityDate)}, ${formatYears(years)} away`
            : `Was due ${UIUtils.formatDate(goal.maturityDate)}`
        }
        action={
          <Stack direction="row" alignItems="center" spacing={0.5}>
            <Chip size="small" color={status.color} label={status.label} sx={{ mr: 1 }} />
            <Tooltip title="Edit">
              <IconButton size="small" onClick={onEdit} aria-label={`Edit ${goal.name}`}>
                <Edit fontSize="small" />
              </IconButton>
            </Tooltip>
            <Tooltip title="Delete">
              <IconButton size="small" onClick={onDelete} aria-label={`Delete ${goal.name}`}>
                <Delete fontSize="small" />
              </IconButton>
            </Tooltip>
          </Stack>
        }
      />
      <CardContent sx={{ pt: 0 }}>
        <Typography variant="body2" color="text.secondary" gutterBottom>
          {formatShare(progress.progressPercentage)} of the target projected by then
        </Typography>
        <LinearProgress
          variant="determinate"
          value={Math.min(progress.progressPercentage, 100)}
          color={status.color === 'default' ? 'primary' : status.color}
          aria-label={`${goal.name} projected progress`}
          sx={{ height: 8, borderRadius: 4, mb: 2.5 }}
        />

        <Grid container spacing={2}>
          {[
            ["Target in today's money", progress.targetAmount],
            ['Needed by then', progress.inflationAdjustedTarget],
            ['Projected by then', progress.projectedValue],
            ['Allocated today', progress.currentValue],
          ].map(([label, amount]) => (
            <Grid key={label} size={6}>
              <Typography variant="body2" color="text.secondary">
                {label}
              </Typography>
              <Typography variant="subtitle1" fontWeight={600}>
                {money(amount as number)}
              </Typography>
            </Grid>
          ))}
        </Grid>

        {progress.status === 'short' && progress.monthlyNeeded > 0 && (
          <Typography variant="body2" sx={{ mt: 2 }}>
            Save <strong>{money(progress.monthlyNeeded)}</strong> a month to close the{' '}
            {money(progress.shortfall)} gap
            {progress.assumedReturn > 0
              ? `, growing at ${formatRate(progress.assumedReturn)} a year as these assets have.`
              : ', with no growth assumed.'}
          </Typography>
        )}

        {progress.drifts.length > 0 && (
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
            Assumes exchange rates keep moving as they have:{' '}
            {progress.drifts.map(describeDrift).join('; ')}.
          </Typography>
        )}

        {goal.allocations.length > 0 && (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 2 }}>
            {goal.allocations.map(allocation => (
              <Chip
                key={allocation.assetId}
                size="small"
                variant="outlined"
                label={`${allocation.asset.name} ${formatShare(allocation.allocationPercentage)}`}
              />
            ))}
          </Box>
        )}
      </CardContent>
    </Card>
  );
}
