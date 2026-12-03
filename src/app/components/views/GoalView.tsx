import { ConfirmDeleteDialog } from '@/app/components/dialogs/ConfirmDeleteDialog';
import { Metric, StatusCard, TintedPanel, Tone } from '@/app/components/views/StatusCard';
import { Goal } from '@/domain/entities/goals/Goal';
import { Currency } from '@/domain/entities/shared/Currency';
import {
  AccessTime,
  AccountBalance,
  CheckCircle,
  Delete,
  Edit,
  Star,
  Timeline,
  TrendingUp,
  Warning,
} from '@mui/icons-material';
import {
  Alert,
  Box,
  CardActions,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  LinearProgress,
  Stack,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import { ReactNode, useState } from 'react';
import { GoalFormContainer } from '../../containers/goal/GoalFormContainer';
import { UIUtils } from '../../utils/UIUtils';

export interface GoalViewProps {
  goal: Goal;
  /**
   * Every amount below is in the base currency, not `goal.currency`: progress is
   * summed from assets that may each be denominated differently, and a target it
   * is compared against has to be in the same unit.
   */
  currency: Currency;
  currentValue: number;
  targetAmount: number;
  inflationAdjustedTarget: number;
  progressPercentage: number;
  shortfall: number;
  unratedCurrencies: Currency[];
  showEditGoal: boolean;
  deleteGoal: (id: number) => void;
  refresh: () => void;
  setShowEditGoal: (show: boolean) => void;
}

export function GoalView({
  goal,
  currency,
  currentValue,
  targetAmount,
  inflationAdjustedTarget,
  progressPercentage,
  shortfall,
  unratedCurrencies,
  showEditGoal,
  deleteGoal,
  refresh,
  setShowEditGoal,
}: GoalViewProps) {
  const theme = useTheme();
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);

  const handleEdit = () => {
    setShowEditGoal(true);
  };

  const handleDelete = () => {
    setShowDeleteConfirmation(true);
  };

  const handleDeleteConfirm = () => {
    deleteGoal(goal.id!);
    setShowDeleteConfirmation(false);
  };

  const handleDeleteCancel = () => {
    setShowDeleteConfirmation(false);
  };

  const yearsToMaturity = goal.getYearsToMaturity();
  const isOverdue = yearsToMaturity <= 0;
  const isAchieved = progressPercentage >= 100;
  const isBehind = progressPercentage < 60 && yearsToMaturity < 2 && !isOverdue;
  const isOnTrack = progressPercentage >= 60 && !isAchieved && !isOverdue;

  const getStatusConfig = (): { status: string; color: Tone; icon: ReactNode } => {
    if (isAchieved) {
      return {
        status: 'Achieved',
        color: 'success.main',
        icon: <CheckCircle sx={{ color: theme.palette.success.main }} />,
      };
    }
    if (isOverdue) {
      return {
        status: 'Overdue',
        color: 'error.main',
        icon: <Warning sx={{ color: theme.palette.error.main }} />,
      };
    }
    if (isBehind) {
      return {
        status: 'Behind Schedule',
        color: 'warning.main',
        icon: <Warning sx={{ color: theme.palette.warning.main }} />,
      };
    }
    if (isOnTrack) {
      return {
        status: 'On Track',
        color: 'primary.main',
        icon: <TrendingUp sx={{ color: theme.palette.primary.main }} />,
      };
    }
    return {
      status: 'In Progress',
      color: 'grey.600',
      icon: <Timeline sx={{ color: theme.palette.grey[600] }} />,
    };
  };

  const statusConfig = getStatusConfig();
  const circularProgress = Math.min(progressPercentage, 100);

  // Time-based urgency indicators
  const getTimeUrgency = () => {
    if (isOverdue) return 'critical';
    if (yearsToMaturity < 1) return 'high';
    if (yearsToMaturity < 3) return 'medium';
    return 'low';
  };

  const timeUrgency = getTimeUrgency();

  const getTimeUrgencyColor = () => {
    switch (timeUrgency) {
      case 'critical':
        return 'error.main';
      case 'high':
        return 'warning.main';
      case 'medium':
        return 'info.main';
      default:
        return 'text.secondary';
    }
  };

  return (
    <>
      <GoalFormContainer
        goalToEdit={goal}
        onClose={() => {
          setShowEditGoal(false);
          refresh();
        }}
        open={showEditGoal}
      />
      <StatusCard
        tone={statusConfig.color}
        icon={statusConfig.icon}
        status={statusConfig.status}
        raisedBand
        aside={
          isOverdue &&
          !isAchieved && (
            <Chip
              label="URGENT"
              size="small"
              sx={{
                bgcolor: 'rgba(255,255,255,0.2)',
                color: 'white',
                fontWeight: 700,
                fontSize: '0.7rem',
              }}
            />
          )
        }
        actions={
          <CardActions sx={{ px: 3, pb: 2, pt: 0 }}>
            <IconButton
              size="small"
              onClick={handleEdit}
              aria-label="edit goal"
              sx={{
                color: theme.palette.primary.main,
                '&:hover': {
                  backgroundColor: alpha(theme.palette.primary.main, 0.1),
                },
              }}
            >
              <Edit />
            </IconButton>
            <IconButton
              size="small"
              onClick={handleDelete}
              aria-label="delete goal"
              sx={{
                color: theme.palette.error.main,
                '&:hover': {
                  backgroundColor: alpha(theme.palette.error.main, 0.1),
                },
              }}
            >
              <Delete />
            </IconButton>
          </CardActions>
        }
      >
        {/* Goal Header */}
        <Box sx={{ mb: 3 }}>
          <Typography
            variant="h6"
            component="h2"
            sx={{ fontWeight: 700, mb: 1, color: 'text.primary' }}
          >
            {goal.name}
          </Typography>

          {/* Time to maturity with urgency indicator */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
            <AccessTime sx={{ fontSize: 16, color: getTimeUrgencyColor() }} />
            <Typography
              variant="body2"
              sx={{
                fontWeight: 500,
                color: getTimeUrgencyColor(),
              }}
            >
              {isOverdue
                ? `${Math.abs(yearsToMaturity).toFixed(1)} years overdue`
                : `${yearsToMaturity.toFixed(1)} years remaining`}
            </Typography>
          </Box>
        </Box>

        {/* Progress Visualization */}
        <Box sx={{ display: 'flex', alignItems: 'center', mb: 3, gap: 2 }}>
          <Box sx={{ position: 'relative' }}>
            <CircularProgress
              variant="determinate"
              value={circularProgress}
              size={80}
              thickness={6}
              sx={{
                color: statusConfig.color,
                '& .MuiCircularProgress-circle': {
                  strokeLinecap: 'round',
                },
              }}
            />
            <Box
              sx={{
                position: 'absolute',
                top: 0,
                left: 0,
                bottom: 0,
                right: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Typography
                variant="caption"
                sx={{
                  fontWeight: 700,
                  fontSize: '0.75rem',
                  color: statusConfig.color,
                }}
              >
                {Math.round(progressPercentage)}%
              </Typography>
            </Box>
          </Box>

          <Box sx={{ flexGrow: 1 }}>
            <Metric label="Current Progress" variant="h6" fontWeight={700} mb={1}>
              {UIUtils.formatCurrency(currentValue, currency)}
            </Metric>
            <Typography variant="body2" color="text.secondary">
              of {UIUtils.formatCurrency(inflationAdjustedTarget, currency)}
            </Typography>
          </Box>
        </Box>

        {unratedCurrencies.length > 0 && (
          <Alert severity="warning" variant="outlined" sx={{ mb: 2 }}>
            Allocated assets in {unratedCurrencies.join(', ')} are counted as zero — no exchange
            rate set.
          </Alert>
        )}

        <Divider sx={{ mb: 2 }} />

        {/* Financial Details */}
        <Stack spacing={2}>
          {/* Original Target vs Inflation Adjusted */}
          <Box>
            <Typography variant="body2" color="text.secondary" gutterBottom>
              Original Target
            </Typography>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography variant="body1" sx={{ fontWeight: 600 }}>
                {UIUtils.formatCurrency(targetAmount, currency)}
              </Typography>
              <Chip
                label={`${UIUtils.formatPercentage(goal.inflationRate * 100)} inflation`}
                size="small"
                variant="outlined"
                color="info"
                sx={{ height: 20, fontSize: '0.7rem' }}
              />
            </Box>
          </Box>

          {/* Shortfall Alert */}
          {shortfall > 0 && (
            <TintedPanel tone="error.main">
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                <Warning sx={{ fontSize: 18, color: 'error.main' }} />
                <Typography variant="body2" color="error.main" sx={{ fontWeight: 600 }}>
                  Funding Gap
                </Typography>
              </Box>
              <Typography variant="h6" color="error.main" sx={{ fontWeight: 700 }}>
                {UIUtils.formatCurrency(shortfall, currency)}
              </Typography>
              <Typography variant="caption" color="error.main">
                Additional funding needed to achieve goal
              </Typography>
            </TintedPanel>
          )}

          {/* Asset Allocations Summary */}
          {goal.allocations.length > 0 && (
            <Box>
              <Typography
                variant="body2"
                color="text.secondary"
                gutterBottom
                sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}
              >
                <AccountBalance sx={{ fontSize: 16 }} />
                Asset Allocations ({goal.allocations.length})
              </Typography>
              <Stack spacing={1.5}>
                {goal.allocations.slice(0, 3).map(allocation => (
                  <Box key={allocation.id}>
                    <Box
                      sx={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        mb: 0.5,
                      }}
                    >
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        {allocation.asset.name}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
                        {UIUtils.formatPercentage(allocation.allocationPercentage)}
                      </Typography>
                    </Box>
                    <LinearProgress
                      variant="determinate"
                      value={allocation.allocationPercentage}
                      sx={{
                        height: 6,
                        borderRadius: 3,
                      }}
                    />
                  </Box>
                ))}
                {goal.allocations.length > 3 && (
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ textAlign: 'center', mt: 1 }}
                  >
                    +{goal.allocations.length - 3} more allocations
                  </Typography>
                )}
              </Stack>
            </Box>
          )}

          {/* Achievement Indicator */}
          {isAchieved && (
            <TintedPanel tone="success.main" sx={{ textAlign: 'center' }}>
              <Star sx={{ fontSize: 24, color: 'success.main', mb: 1 }} />
              <Typography variant="body2" color="success.main" sx={{ fontWeight: 600 }}>
                🎉 Goal Achieved!
              </Typography>
              <Typography variant="caption" color="success.main">
                Congratulations on reaching your financial target
              </Typography>
            </TintedPanel>
          )}
        </Stack>
      </StatusCard>

      {/* Delete Confirmation Dialog */}
      <ConfirmDeleteDialog
        open={showDeleteConfirmation}
        title="Delete Goal"
        onCancel={handleDeleteCancel}
        onConfirm={handleDeleteConfirm}
      >
        Are you sure you want to delete &quot;{goal.name}&quot;? This action cannot be undone and
        will also delete all associated asset allocations and progress tracking.
      </ConfirmDeleteDialog>
    </>
  );
}
