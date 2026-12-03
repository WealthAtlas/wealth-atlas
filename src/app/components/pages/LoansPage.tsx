import { CardSkeletons } from '@/app/components/common/CardSkeletons';
import { EmptyState } from '@/app/components/common/EmptyState';
import { UnratedCurrencyAlert } from '@/app/components/common/UnratedCurrencyAlert';
import { Currency } from '@/domain/entities/shared/Currency';
import { Loan } from '@/domain/entities/loans/Loan';
import { Add } from '@mui/icons-material';
import { Box, Fab, Grid, Typography } from '@mui/material';
import { LoanFormContainer } from '../../containers/loan/LoanFormContainer';
import { LoanViewContainer } from '../../containers/loan/LoanViewContainer';
import { UIUtils } from '../../utils/UIUtils';

export interface LoansPageProps {
  isLoading: boolean;
  loans: Loan[];
  showAddLoan: boolean;
  portfolioMetrics: {
    totalOutstanding: number;
    totalPaid: number;
    totalInterestAmount: number;
    totalLoans: number;
    currency: Currency;
    unratedCurrencies: Currency[];
  };
  refresh: () => void;
  deleteLoan: (id: number) => void;
  setShowAddLoan: (show: boolean) => void;
}

export function LoansPage({
  isLoading,
  loans,
  showAddLoan,
  portfolioMetrics,
  refresh,
  deleteLoan,
  setShowAddLoan,
}: LoansPageProps) {
  return (
    <>
      <LoanFormContainer
        loanToEdit={undefined}
        onClose={() => {
          setShowAddLoan(false);
          refresh();
        }}
        open={showAddLoan}
      />
      <Box sx={{ p: 3, pb: 10 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
          <Box>
            <Typography variant="h4" component="h1" gutterBottom>
              Loans
            </Typography>
            <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  Total Outstanding
                </Typography>
                <Typography variant="h6">
                  {UIUtils.formatCurrency(
                    portfolioMetrics.totalOutstanding,
                    portfolioMetrics.currency
                  )}
                </Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  Total Paid
                </Typography>
                <Typography variant="h6">
                  {UIUtils.formatCurrency(portfolioMetrics.totalPaid, portfolioMetrics.currency)}
                </Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  Interest Amount
                </Typography>
                <Typography variant="h6" color="warning.main">
                  {UIUtils.formatCurrency(
                    portfolioMetrics.totalInterestAmount,
                    portfolioMetrics.currency
                  )}
                </Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  Total Loans
                </Typography>
                <Typography variant="h6">{portfolioMetrics.totalLoans}</Typography>
              </Box>
            </Box>
          </Box>
        </Box>

        <UnratedCurrencyAlert currencies={portfolioMetrics.unratedCurrencies} subject="Loans" />

        <Grid container spacing={3}>
          {isLoading && <CardSkeletons />}
          {loans.map(loan => (
            <LoanViewContainer
              key={loan.id}
              loanId={loan.id!}
              deleteLoan={deleteLoan}
              refresh={refresh}
            />
          ))}
        </Grid>

        {!isLoading && loans.length === 0 && (
          <EmptyState
            title="No loans yet"
            actionLabel="Add loan"
            onAction={() => setShowAddLoan(true)}
          >
            Add a loan and its EMI schedule to see what you owe and what it costs.
          </EmptyState>
        )}

        <Fab
          color="primary"
          aria-label="add loan"
          onClick={() => setShowAddLoan(true)}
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
