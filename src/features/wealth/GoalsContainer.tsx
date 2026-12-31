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
import { InsightService } from '@/platform/InsightService';
import { IInsight } from '@/shared/Insight';
import { useClaudeCheck } from '@/ui/useClaudeCheck';
import { goalCheck } from './GoalCheck';
import { Logger } from '@/shared/Logger';
import React, { useCallback, useState } from 'react';
import { GoalFormContainer } from './GoalFormContainer';

const NO_INSIGHTS = new Map<number, IInsight[]>();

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

  const insightService = React.useMemo(() => new InsightService(), []);
  const [insights, reloadInsights] = useLoaded(
    useCallback(() => insightService.getAll('goal'), [insightService]),
    NO_INSIGHTS,
    'insights'
  );
  const { asking, failures } = useClaudeCheck(
    goalCheck,
    useCallback(() => void reloadInsights(), [reloadInsights])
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
        insights={insights}
        asking={asking}
        checkFailures={failures}
        onAskClaude={goal =>
          void goalCheck.check(goal).catch(error => notify((error as Error).message, 'error'))
        }
        onEdit={setGoalToEdit}
        onDelete={goal =>
          confirmDelete(
            `Delete ${goal.name}?`,
            'Its allocations and insights are removed; the assets themselves are kept. This cannot be undone.',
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
