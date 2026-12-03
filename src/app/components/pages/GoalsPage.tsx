import { CardSkeletons } from '@/app/components/common/CardSkeletons';
import { EmptyState } from '@/app/components/common/EmptyState';
import { UnratedCurrencyAlert } from '@/app/components/common/UnratedCurrencyAlert';
import { Currency } from '@/domain/entities/shared/Currency';
import { Goal } from '@/domain/entities/goals/Goal';
import { Add } from '@mui/icons-material';
import { Box, Fab, Grid, Typography } from '@mui/material';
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
      <Box sx={{ p: 3, pb: 10 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
          <Box>
            <Typography variant="h4" component="h1" gutterBottom>
              Goals
            </Typography>
            <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  Total Target
                </Typography>
                <Typography variant="h6">
                  {UIUtils.formatCurrency(goalMetrics.totalTargetAmount, goalMetrics.currency)}
                </Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  Inflation Adjusted
                </Typography>
                <Typography variant="h6">
                  {UIUtils.formatCurrency(
                    goalMetrics.totalInflationAdjustedTarget,
                    goalMetrics.currency
                  )}
                </Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  Current Value
                </Typography>
                <Typography variant="h6">
                  {UIUtils.formatCurrency(goalMetrics.totalCurrentValue, goalMetrics.currency)}
                </Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  Avg. Years to Maturity
                </Typography>
                <Typography variant="h6">
                  {goalMetrics.averageYearsToMaturity.toFixed(1)} years
                </Typography>
              </Box>
            </Box>
          </Box>
        </Box>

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

        <Fab
          color="primary"
          aria-label="add goal"
          onClick={() => setShowAddGoal(true)}
          sx={{
            position: 'fixed',
            bottom: 80,
            right: 16,
          }}
        >
          <Add />
        </Fab>
      </Box>
    </>
  );
}
