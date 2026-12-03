import { PageShell } from '@/app/components/common/PageShell';
import { StatRow } from '@/app/components/common/StatRow';
import { CardSkeletons } from '@/app/components/common/CardSkeletons';
import { EmptyState } from '@/app/components/common/EmptyState';
import { UnratedCurrencyAlert } from '@/app/components/common/UnratedCurrencyAlert';
import { Currency } from '@/domain/entities/shared/Currency';
import { Goal } from '@/domain/entities/goals/Goal';

import { Grid } from '@mui/material';
import { UIUtils } from '../../utils/UIUtils';
import { GoalFormContainer } from '../../containers/goal/GoalFormContainer';
import { GoalViewContainer } from '../../containers/goal/GoalViewContainer';

export interface GoalsPageProps {
  isLoading: boolean;
  goals: Goal[];
  showAddGoal: boolean;
  goalMetrics: {
    totalTargetAmount: number;
    totalInflationAdjustedTarget: number;
    totalCurrentValue: number;
    averageYearsToMaturity: number;
    currency: Currency;
    unratedCurrencies: Currency[];
  };
  refresh: () => void;
  deleteGoal: (id: number) => void;
  setShowAddGoal: (show: boolean) => void;
}

export function GoalsPage({
  isLoading,
  goals,
  showAddGoal,
  goalMetrics,
  refresh,
  deleteGoal,
  setShowAddGoal,
}: GoalsPageProps) {
  return (
    <>
      <GoalFormContainer
        goalToEdit={undefined}
        onClose={() => {
          setShowAddGoal(false);
          refresh();
        }}
        open={showAddGoal}
      />
      <PageShell
        title="Goals"
        primaryAction={{ label: 'Add goal', onClick: () => setShowAddGoal(true) }}
      >
        <StatRow
          stats={[
            {
              label: 'Target',
              value: UIUtils.formatCurrency(goalMetrics.totalTargetAmount, goalMetrics.currency),
            },
            {
              label: 'Target after inflation',
              value: UIUtils.formatCurrency(
                goalMetrics.totalInflationAdjustedTarget,
                goalMetrics.currency
              ),
            },
            {
              label: 'Allocated today',
              value: UIUtils.formatCurrency(goalMetrics.totalCurrentValue, goalMetrics.currency),
            },
            {
              label: 'Average time left',
              value: `${goalMetrics.averageYearsToMaturity.toFixed(1)} years`,
            },
          ]}
        />

        <UnratedCurrencyAlert
          currencies={goalMetrics.unratedCurrencies}
          subject="Assets allocated to goals"
        />

        <Grid container spacing={3}>
          {isLoading && <CardSkeletons />}
          {goals.map(goal => (
            <GoalViewContainer
              key={goal.id}
              goalId={goal.id!}
              deleteGoal={deleteGoal}
              refresh={refresh}
            />
          ))}
        </Grid>

        {!isLoading && goals.length === 0 && (
          <EmptyState
            title="No goals yet"
            actionLabel="Add goal"
            onAction={() => setShowAddGoal(true)}
          >
            Set a target and a date, then allocate assets to see whether you are on track.
          </EmptyState>
        )}
      </PageShell>
    </>
  );
}
