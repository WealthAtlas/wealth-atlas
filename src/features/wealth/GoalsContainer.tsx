import { GoalsPage } from './GoalsPage';
import { useCurrency } from '@/ui/CurrencyContext';
import { useNotification } from '@/ui/NotificationContext';
import { useConfirmDelete } from '@/ui/useConfirmDelete';
import { useLoaded } from '@/ui/useLoaded';
import { Goal } from './Goal';
import {
  computeGoalPortfolioTotals,
  computeGoalProgress,
  GoalService,
  sharesByAsset,
} from './GoalService';
import { Logger } from '@/shared/Logger';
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
        .map(goal => ({
          goal,
          progress: computeGoalProgress(goal, converter),
          shares: sharesByAsset(goals, goal.id, converter, goal.currency),
        })),
    [goals, converter]
  );

  return (
    <>
      <GoalsPage
        isLoading={isLoading}
        goals={goalsWithProgress}
        goalMetrics={goalMetrics}
        onEdit={setGoalToEdit}
        onDelete={goal =>
          confirmDelete(
            `Delete ${goal.name}?`,
            'Its allocations are removed; the assets themselves are kept. This cannot be undone.',
            () => void deleteGoal(goal.id!)
          )
        }
        onAdd={() => setShowAddGoal(true)}
      />
      <GoalFormContainer
        open={showAddGoal}
        goalToEdit={undefined}
        onClose={() => {
          setShowAddGoal(false);
          void loadGoals();
        }}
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
