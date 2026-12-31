import { formatYears } from '@/shared/NumberFormat';
import { PageShell } from '@/ui/PageShell';
import { StatRow } from '@/ui/StatRow';
import { CardSkeletons } from '@/ui/CardSkeletons';
import { EmptyState } from '@/ui/EmptyState';
import { UnratedCurrencyAlert } from '@/ui/UnratedCurrencyAlert';
import { Currency } from '@/shared/Currency';
import { IInsight } from '@/shared/Insight';
import { Goal } from './Goal';
import { GoalProgress, GoalShare } from './GoalService';
import { GoalView } from './GoalView';

import { Grid } from '@mui/material';
import { UIUtils } from '@/ui/UIUtils';

export interface GoalsPageProps {
  isLoading: boolean;
  goals: { goal: Goal; progress: GoalProgress; shares: Map<number, GoalShare[]> }[];
  goalMetrics: {
    totalTargetAmount: number;
    totalInflationAdjustedTarget: number;
    totalCurrentValue: number;
    averageYearsToMaturity: number;
    currency: Currency;
    unratedCurrencies: Currency[];
  };
  /** By the goal's id. */
  insights: ReadonlyMap<number, IInsight[]>;
  asking: ReadonlySet<number>;
  checkFailures: ReadonlyMap<number, string>;
  onAskClaude: (goal: Goal) => void;
  onEdit: (goal: Goal) => void;
  onDelete: (goal: Goal) => void;
  onAdd: () => void;
}

export function GoalsPage({
  isLoading,
  goals,
  goalMetrics,
  insights,
  asking,
  checkFailures,
  onAskClaude,
  onEdit,
  onDelete,
  onAdd,
}: GoalsPageProps) {
  return (
    <PageShell title="Goals" primaryAction={{ label: 'Add goal', onClick: onAdd }}>
      <StatRow
        stats={[
          {
            label: 'Target',
            value: UIUtils.formatCompact(goalMetrics.totalTargetAmount, goalMetrics.currency),
          },
          {
            label: 'Target after inflation',
            value: UIUtils.formatCompact(
              goalMetrics.totalInflationAdjustedTarget,
              goalMetrics.currency
            ),
          },
          {
            label: 'Allocated today',
            value: UIUtils.formatCompact(goalMetrics.totalCurrentValue, goalMetrics.currency),
          },
          {
            label: 'Average time left',
            value: formatYears(goalMetrics.averageYearsToMaturity),
          },
        ]}
      />

      <UnratedCurrencyAlert
        currencies={goalMetrics.unratedCurrencies}
        subject="Assets allocated to goals"
      />

      <Grid container spacing={{ xs: 2, sm: 3, lg: 4 }}>
        {isLoading && <CardSkeletons wide count={2} />}
        {goals.map(({ goal, progress, shares }) => (
          <Grid key={goal.id} size={{ xs: 12, lg: 6 }}>
            <GoalView
              goal={goal}
              progress={progress}
              shares={shares}
              insights={insights.get(goal.id!) ?? []}
              isAsking={asking.has(goal.id!)}
              checkFailure={checkFailures.get(goal.id!)}
              onAskClaude={() => onAskClaude(goal)}
              onEdit={() => onEdit(goal)}
              onDelete={() => onDelete(goal)}
            />
          </Grid>
        ))}
      </Grid>

      {!isLoading && goals.length === 0 && (
        <EmptyState title="No goals yet" actionLabel="Add goal" onAction={onAdd}>
          Set a target and a date, then allocate assets to see whether you are on track.
        </EmptyState>
      )}
    </PageShell>
  );
}
