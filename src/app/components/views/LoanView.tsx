import { ConfirmDeleteDialog } from '@/app/components/dialogs/ConfirmDeleteDialog';
import {
  Metric,
  StatusCard,
  StatusPanel,
  TintedPanel,
  Tone,
} from '@/app/components/views/StatusCard';
import { UIUtils } from '@/app/utils/UIUtils';
import { Loan } from '@/domain/entities/loans/Loan';
import { daysBetween, utcToday } from '@/domain/utils/DateUtils';
import {
  AccessTime,
  CheckCircle,
  CreditCard,
  Delete,
  Edit,
  Payment,
  Schedule,
  TrendingFlat,
  TrendingUp,
  Warning,
} from '@mui/icons-material';
import {
  Box,
  Grid,
  IconButton,
  LinearProgress,
  Stack,
  Tooltip,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import { ReactNode, useState } from 'react';
import { LoanFormContainer } from '../../containers/loan/LoanFormContainer';

export interface LoanViewProps {
  loan: Loan;
  showEditLoan: boolean;
  setShowEditLoan: (show: boolean) => void;
  showEMIList: boolean;
  setShowEMIList: (show: boolean) => void;
  showPaymentList: boolean;
  setShowPaymentList: (show: boolean) => void;
  deleteLoan: (id: number) => void;
  refresh: () => void;
}

export function LoanView({
  loan,
  deleteLoan,
  setShowEditLoan,
  showEditLoan,
  setShowEMIList,
  setShowPaymentList,
  refresh,
}: LoanViewProps) {
  const theme = useTheme();
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);

  const getStatusConfig = (): { status: string; color: Tone; icon: ReactNode } => {
    if (loan.isFullyPaid()) {
      return { status: 'Fully Paid', color: 'success.main', icon: <CheckCircle /> };
    }
    const overdue = loan.getOverduePaymentsCount();
    if (overdue > 0) {
      return {
        status: `${overdue} Overdue`,
        color: 'error.main',
        icon: <Warning />,
      };
    }
    if (loan.getOutstandingAmount() > 0) {
      return { status: 'Active', color: 'primary.main', icon: <CreditCard /> };
    }
    return { status: 'Unknown', color: 'grey.600', icon: <TrendingFlat /> };
  };

  const statusConfig = getStatusConfig();

  // Calculate repayment progress
  const totalPaid = loan.getPaidAmount();
  const totalLoanAmount = loan.getTotalAmount();
  const outstandingPrincipal = loan.getOutstandingPrincipal();
  const repaymentProgress = totalLoanAmount > 0 ? (totalPaid / totalLoanAmount) * 100 : 0;

  // A loan's IRR is its cost of borrowing, so the coloring runs the opposite
  // way from an asset's: low is good (green), high is bad (red). Shared
  // between the header trend icon and the "IRR (Annual)" metric tile below so
  // the two can never disagree about what counts as a "high" rate.
  const getIrrColor = (irr: number) => {
    if (irr > 15) return 'error.main';
    if (irr > 8) return 'warning.main';
    return 'success.main';
  };

  const getTrendIcon = () => {
    const irr = loan.getIRR();
    const color = getIrrColor(irr);
    return irr > 8 ? <TrendingUp sx={{ color }} /> : <TrendingFlat sx={{ color }} />;
  };

  // Days until next payment
  const getDaysToNextPayment = () => {
    if (!loan.getNextPaymentDate() || loan.isFullyPaid()) return null;
    const nextPayment = loan.getNextPaymentDate();
    if (!nextPayment) return null;
    return daysBetween(utcToday(), nextPayment);
  };

  const daysToNextPayment = getDaysToNextPayment();

  const getNextPaymentUrgency = (): { color: Tone; text: string } | null => {
    // 0 is "due today", so test for absence rather than falsiness.
    if (daysToNextPayment === null) return null;
    if (daysToNextPayment < 0) return { color: 'error.main', text: 'Overdue' };
    if (daysToNextPayment <= 7) return { color: 'warning.main', text: 'Due Soon' };
    return { color: 'text.secondary', text: 'Upcoming' };
  };

  const nextPaymentUrgency = getNextPaymentUrgency();

  const handleDeleteClick = () => {
    setShowDeleteConfirmation(true);
  };

  const handleDeleteConfirm = () => {
    deleteLoan(loan.id!);
    setShowDeleteConfirmation(false);
  };

  const handleDeleteCancel = () => {
    setShowDeleteConfirmation(false);
  };

  return (
    <>
      <LoanFormContainer
        loanToEdit={loan}
        onClose={() => {
          setShowEditLoan(false);
          refresh();
        }}
        open={showEditLoan}
      />
      <StatusCard
        tone={statusConfig.color}
        icon={statusConfig.icon}
        status={statusConfig.status}
        aside={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            {getTrendIcon()}
            <Typography variant="body2" fontWeight={600}>
              {UIUtils.formatPercentage(loan.getIRR())} IRR
            </Typography>
          </Box>
        }
      >
        {/* Loan Header */}
        <Box sx={{ mb: 3 }}>
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              mb: 2,
            }}
          >
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography
                variant="h6"
                component="h3"
                sx={{
                  fontWeight: 700,
                  mb: 1,
                  color: 'text.primary',
                  wordBreak: 'break-word',
                }}
              >
                {loan.name}
              </Typography>
              {loan.description && (
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{
                    mb: 1,
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {loan.description}
                </Typography>
              )}
            </Box>

            {/* Action Buttons */}
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, ml: 2 }}>
              <Tooltip title="Edit Loan">
                <IconButton
                  size="small"
                  onClick={() => setShowEditLoan(true)}
                  sx={{
                    bgcolor: 'action.hover',
                    '&:hover': { bgcolor: 'primary.light', color: 'primary.contrastText' },
                  }}
                >
                  <Edit fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title="Delete Loan">
                <IconButton
                  size="small"
                  onClick={handleDeleteClick}
                  sx={{
                    bgcolor: 'action.hover',
                    '&:hover': { bgcolor: 'error.light', color: 'error.contrastText' },
                  }}
                >
                  <Delete fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>
          </Box>
        </Box>

        {/* Debt Progress Visualization */}
        <StatusPanel tone={statusConfig.color}>
          <Box sx={{ mb: 2 }}>
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                mb: 1,
              }}
            >
              <Typography variant="body2" color="text.secondary">
                Repayment Progress
              </Typography>
              <Typography variant="body2" fontWeight={600} sx={{ color: statusConfig.color }}>
                {Math.round(repaymentProgress)}% paid
              </Typography>
            </Box>
            <LinearProgress
              variant="determinate"
              value={Math.min(repaymentProgress, 100)}
              sx={{
                height: 8,
                borderRadius: 4,
                backgroundColor: alpha(theme.palette.grey[400], 0.3),
                '& .MuiLinearProgress-bar': {
                  borderRadius: 4,
                  bgcolor: statusConfig.color,
                },
              }}
            />
          </Box>

          <Grid container spacing={2}>
            <Grid size={6}>
              <Metric
                label="Outstanding Principal"
                variant="h6"
                fontWeight={700}
                sx={{
                  color: outstandingPrincipal > 0 ? 'error.main' : 'success.main',
                }}
              >
                {UIUtils.formatCurrency(outstandingPrincipal, loan.currency)}
              </Metric>
            </Grid>
            <Grid size={6}>
              <Metric label="Total Paid" variant="h6" fontWeight={700} color="success.main">
                {UIUtils.formatCurrency(totalPaid, loan.currency)}
              </Metric>
            </Grid>
          </Grid>
        </StatusPanel>

        {/* Key Financial Metrics */}
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid size={6}>
            <Metric label="Principal Amount">
              {UIUtils.formatCurrency(loan.principalAmount, loan.currency)}
            </Metric>
          </Grid>

          <Grid size={6}>
            <Metric label="Interest Amount" color="warning.main">
              {UIUtils.formatCurrency(loan.getInterestAmount(), loan.currency)}
            </Metric>
          </Grid>

          <Grid size={6}>
            <Metric label="Remaining Repayments">
              {UIUtils.formatCurrency(loan.getOutstandingAmount(), loan.currency)}
            </Metric>
          </Grid>

          <Grid size={6}>
            <Metric label="Start Date" fontWeight={500}>
              {UIUtils.formatDate(loan.startDate)}
            </Metric>
          </Grid>

          <Grid size={6}>
            <Metric label="Payments Made">{loan.payments.length}</Metric>
          </Grid>

          <Grid size={6}>
            <Metric
              label="IRR (Annual)"

              sx={{ color: getIrrColor(loan.getIRR()) }}
            >
              {UIUtils.formatPercentage(loan.getIRR())}
            </Metric>
          </Grid>

          <Grid size={6}>
            <Metric label="Interest Rate (Overall)" color="warning.main">
              {UIUtils.formatPercentage(loan.getOverallInterestRate())}
            </Metric>
          </Grid>
        </Grid>

        {/* Next Payment Alert */}
        {!loan.isFullyPaid() && loan.getNextPaymentDate() && nextPaymentUrgency && (
          <TintedPanel tone={nextPaymentUrgency.color} sx={{ mb: 3 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
              <AccessTime sx={{ fontSize: 18, color: nextPaymentUrgency.color }} />
              <Typography variant="body2" sx={{ color: nextPaymentUrgency.color, fontWeight: 600 }}>
                Next Payment {nextPaymentUrgency.text}
              </Typography>
            </Box>
            <Typography variant="body1" fontWeight={600}>
              {loan.getNextPaymentDate() && UIUtils.formatDate(loan.getNextPaymentDate()!)}
            </Typography>
            {daysToNextPayment !== null && (
              <Typography variant="caption" sx={{ color: nextPaymentUrgency.color }}>
                {daysToNextPayment > 0
                  ? `in ${daysToNextPayment} day${daysToNextPayment !== 1 ? 's' : ''}`
                  : daysToNextPayment === 0
                    ? 'due today'
                    : `${Math.abs(daysToNextPayment)} day${Math.abs(daysToNextPayment) !== 1 ? 's' : ''} overdue`}
              </Typography>
            )}
          </TintedPanel>
        )}

        {/* Action Buttons */}
        <Stack direction="row" spacing={1} justifyContent="center">
          <Tooltip title="View Payment History">
            <IconButton
              onClick={() => setShowPaymentList(true)}
              sx={{
                bgcolor: alpha(theme.palette.primary.main, 0.1),
                color: 'primary.main',
                '&:hover': { bgcolor: 'primary.main', color: 'primary.contrastText' },
                flex: 1,
                borderRadius: 2,
                py: 1,
              }}
            >
              <Payment />
              <Typography variant="caption" sx={{ ml: 1, fontWeight: 600 }}>
                Payments
              </Typography>
            </IconButton>
          </Tooltip>

          <Tooltip title="View EMI Schedules">
            <IconButton
              onClick={() => setShowEMIList(true)}
              sx={{
                bgcolor: alpha(theme.palette.secondary.main, 0.1),
                color: 'secondary.main',
                '&:hover': { bgcolor: 'secondary.main', color: 'secondary.contrastText' },
                flex: 1,
                borderRadius: 2,
                py: 1,
              }}
            >
              <Schedule />
              <Typography variant="caption" sx={{ ml: 1, fontWeight: 600 }}>
                EMI ({loan.emis.length})
              </Typography>
            </IconButton>
          </Tooltip>
        </Stack>
      </StatusCard>

      {/* Delete Confirmation Dialog */}
      <ConfirmDeleteDialog
        open={showDeleteConfirmation}
        title="Delete Loan"
        onCancel={handleDeleteCancel}
        onConfirm={handleDeleteConfirm}
      >
        Are you sure you want to delete &quot;{loan.name}&quot;? This action cannot be undone and
        will also delete all associated EMI schedules and payment records.
      </ConfirmDeleteDialog>
    </>
  );
}
