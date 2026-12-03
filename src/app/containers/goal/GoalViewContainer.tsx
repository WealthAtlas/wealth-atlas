import { useCurrency } from '@/app/components/providers/CurrencyContext';
import { useLoaded } from '@/app/utils/useLoaded';
import { GoalView } from '@/app/components/views/GoalView';
import { computeGoalProgress, GoalService } from '@/domain/services/GoalService';
import React, { useCallback } from 'react';

export interface GoalViewContainerProps {
  goalId: number;
  deleteGoal: (id: number) => void;
  refresh: () => void;
}

export function GoalViewContainer({ goalId, deleteGoal, refresh }: GoalViewContainerProps) {
  const { converter, baseCurrency } = useCurrency();
  const [showEditGoal, setShowEditGoal] = React.useState(false);
  const goalService = React.useMemo(() => new GoalService(), []);

  const [goal, loadGoal] = useLoaded(
    useCallback(
      async () => (await goalService.getAllGoals()).find(row => row.id === goalId),
      [goalService, goalId]
    ),
    undefined,
    'goal'
  );

  if (!goal) {
    return null;
  }

  const progress = computeGoalProgress(goal, converter);

  return (
    <GoalView
      goal={goal}
      currency={baseCurrency}
      // The card weighs what the allocations should be worth by the maturity
      // date against an inflation-adjusted target — both sides at that date.
      currentValue={progress.projectedValue}
      targetAmount={progress.targetAmount}
      inflationAdjustedTarget={progress.inflationAdjustedTarget}
      progressPercentage={progress.progressPercentage}
      shortfall={progress.shortfall}
      unratedCurrencies={progress.unratedCurrencies}
      showEditGoal={showEditGoal}
      deleteGoal={deleteGoal}
      refresh={() => {
        loadGoal();
        refresh();
      }}
      setShowEditGoal={setShowEditGoal}
    />
  );
}
