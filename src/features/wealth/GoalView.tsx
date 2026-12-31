import { Text } from '@/ui/Text';
import { RowActions } from '@/ui/RowActions';
import { formatRate, formatShare, formatYears } from '@/shared/NumberFormat';
import { UIUtils } from '@/ui/UIUtils';
import { ClaudeSection } from '@/ui/ClaudeSection';
import { IInsight } from '@/shared/Insight';
import { Goal } from './Goal';
import {
  GoalProgress,
  GoalShare,
  GoalStatus,
  describeDrift,
  describeShares,
  totalShare,
} from './GoalService';
import {
  Box,
  Card,
  CardContent,
  CardHeader,
  Chip,
  ChipProps,
  Grid,
  LinearProgress,
  Stack,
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
  /** Its assets' shares in other goals, valued today in this goal's currency. */
  shares: Map<number, GoalShare[]>;
  insights: IInsight[];
  isAsking: boolean;
  checkFailure: string | undefined;
  onAskClaude: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

/** One goal: where it is projected to land against what it will cost by then. */
export function GoalView(props: GoalViewProps) {
  const { goal, progress, shares, onEdit, onDelete } = props;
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
            <RowActions subject={goal.name} onEdit={onEdit} onDelete={onDelete} />
          </Stack>
        }
      />
      <CardContent sx={{ pt: 0 }}>
        <Text kind="muted" gutterBottom>
          {formatShare(progress.progressPercentage)} of the target projected by then
        </Text>
        <LinearProgress
          variant="determinate"
          value={Math.min(progress.progressPercentage, 100)}
          color={status.color === 'default' ? 'primary' : status.color}
          aria-label={`${goal.name} projected progress`}
          sx={{ mb: 3 }}
        />

        <Grid container spacing={2}>
          {[
            ["Target in today's money", progress.targetAmount],
            ['Needed by then', progress.inflationAdjustedTarget],
            ['Projected by then', progress.projectedValue],
            ['Allocated today', progress.currentValue],
          ].map(([label, amount]) => (
            <Grid key={label} size={6}>
              <Text kind="muted">{label}</Text>
              <Text kind="subtitle" fontWeight={600}>
                {money(amount as number)}
              </Text>
            </Grid>
          ))}
        </Grid>

        {progress.status === 'short' && progress.monthlyNeeded > 0 && (
          <Text sx={{ mt: 2 }}>
            Save <strong>{money(progress.monthlyNeeded)}</strong> a month to close the{' '}
            {money(progress.shortfall)} gap
            {progress.assumedReturn > 0
              ? `, growing at ${formatRate(progress.assumedReturn)} a year as these assets have.`
              : ', with no growth assumed.'}
          </Text>
        )}

        {progress.drifts.length > 0 && (
          <Text kind="hint" display="block" sx={{ mt: 1 }}>
            Assumes exchange rates keep moving as they have:{' '}
            {progress.drifts.map(describeDrift).join('; ')}.
          </Text>
        )}

        {goal.allocations.length > 0 && (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 2 }}>
            {goal.allocations.map(allocation => {
              const others = shares.get(allocation.assetId);
              const over = !!others && totalShare(allocation.allocationPercentage, others) > 100;
              return (
                <Chip
                  key={allocation.assetId}
                  size="small"
                  variant="outlined"
                  color={over ? 'warning' : others ? 'info' : 'default'}
                  label={`${allocation.asset.name} ${formatShare(allocation.allocationPercentage)}`}
                />
              );
            })}
          </Box>
        )}

        {goal.allocations.flatMap(allocation => {
          const others = shares.get(allocation.assetId);
          if (!others) return [];
          const total = totalShare(allocation.allocationPercentage, others);
          return (
            <Text
              key={allocation.assetId}
              kind="hint"
              display="block"
              color={total > 100 ? 'warning.main' : undefined}
              sx={{ mt: 1 }}
            >
              {allocation.asset.name}: also {describeShares(others, money)}
              {total > 100 && ` · ${formatShare(total)} across goals`}
            </Text>
          );
        })}

        <ClaudeSection
          flat
          insights={props.insights}
          intro={`Claude can look up whether ${formatRate(goal.inflationRate * 100)} inflation a year fits this goal. It gets the name, currency and date, never amounts.`}
          ask={
            years > 0
              ? {
                  isAsking: props.isAsking,
                  failure: props.checkFailure,
                  onAsk: props.onAskClaude,
                }
              : undefined
          }
        />
      </CardContent>
    </Card>
  );
}
