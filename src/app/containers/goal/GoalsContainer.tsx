import { GoalsPage } from '@/app/components/pages/GoalsPage';
import { useCurrency } from '@/app/components/providers/CurrencyContext';
import { useNotification } from '@/app/components/providers/NotificationContext';
import { useConfirmDelete } from '@/app/utils/useConfirmDelete';
import { useLoaded } from '@/app/utils/useLoaded';
import { Goal } from '@/domain/entities/goals/Goal';
import {
  computeGoalPortfolioTotals,
  computeGoalProgress,
  GoalService,
} from '@/domain/services/GoalService';
import { Logger } from '@/domain/utils/Logger';
import React, { useCallback, useState } from 'react';
import { GoalFormContainer } from './GoalFormContainer';

export function GoalsContainer() {
  const { notify } = useNotification();
  const { converter } = useCurrency();
  const [showAddGoal, setShowAddGoal] = useState(false);
  const [goalToEdit, setGoalToEdit] = useState<Goal>();
  const [confirmDelete, confirmDialog] = useConfirmDelete();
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

  // Soonest first: the goal with the least time left is the one to act on.
  const goalsWithProgress = React.useMemo(
    () =>
      [...goals]
        .sort((a, b) => a.maturityDate.getTime() - b.maturityDate.getTime())
        .map(goal => ({ goal, progress: computeGoalProgress(goal, converter) })),
    [goals, converter]
  );

  return (
    <>
      <GoalsPage
        isLoading={isLoading}
        goals={goalsWithProgress}
        goalMetrics={goalMetrics}
        showAddGoal={showAddGoal}
        refresh={loadGoals}
        onEdit={setGoalToEdit}
        onDelete={goal =>
          confirmDelete(
            `Delete ${goal.name}?`,
            'Its allocations are removed; the assets themselves are kept. This cannot be undone.',
            () => void deleteGoal(goal.id!)
          )
        }
        setShowAddGoal={setShowAddGoal}
      />
      {/* Mounted per use, so each opening starts from the goal it was given. */}
      {goalToEdit && (
        <GoalFormContainer
          open
          goalToEdit={goalToEdit}
          onClose={() => {
            setGoalToEdit(undefined);
            void loadGoals();
          }}
        />
      )}
      {confirmDialog}
    </>
  );
}
