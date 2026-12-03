import { useNotification } from '@/app/components/providers/NotificationContext';
import { useCurrency } from '@/app/components/providers/CurrencyContext';
import { useLoaded } from '@/app/utils/useLoaded';
import { GoalsPage } from '@/app/components/pages/GoalsPage';
import { computeGoalPortfolioTotals, GoalService } from '@/domain/services/GoalService';
import { Logger } from '@/domain/utils/Logger';
import React, { useCallback } from 'react';

export function GoalsContainer() {
  const { notify } = useNotification();
  const { converter } = useCurrency();
  const [showAddGoal, setShowAddGoal] = React.useState(false);
  const goalService = React.useMemo(() => new GoalService(), []);
  const [goals, loadGoals, isLoading] = useLoaded(
    useCallback(() => goalService.getAllGoals(), [goalService]),
    [],
    'goals'
  );

  const deleteGoal = useCallback(
    async (id: number) => {
      try {
        await goalService.deleteGoal(id);
        await loadGoals();
      } catch (error) {
        Logger.error('Failed to delete goal:', error);
        notify('Could not delete the goal', 'error');
      }
    },
    [goalService, loadGoals, notify]
  );

  const goalMetrics = React.useMemo(
    () => computeGoalPortfolioTotals(goals, converter),
    [goals, converter]
  );

  return (
    <>
      <GoalsPage
        isLoading={isLoading}
        goals={goals}
        goalMetrics={goalMetrics}
        showAddGoal={showAddGoal}
        refresh={loadGoals}
        deleteGoal={deleteGoal}
        setShowAddGoal={setShowAddGoal}
      />
    </>
  );
}
