import { PageShell } from '@/app/components/common/PageShell';
import { StatRow } from '@/app/components/common/StatRow';
import { CardSkeletons } from '@/app/components/common/CardSkeletons';
import { EmptyState } from '@/app/components/common/EmptyState';
import { UnratedCurrencyAlert } from '@/app/components/common/UnratedCurrencyAlert';
import { Currency } from '@/domain/entities/shared/Currency';
import { Loan } from '@/domain/entities/loans/Loan';

import { Grid } from '@mui/material';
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
      <PageShell
        title="Loans"
        primaryAction={{ label: 'Add loan', onClick: () => setShowAddLoan(true) }}
      >
        <StatRow
          stats={[
            {
              label: 'Outstanding principal',
              value: UIUtils.formatCurrency(
                portfolioMetrics.totalOutstanding,
                portfolioMetrics.currency
              ),
            },
            {
              label: 'Paid so far',
              value: UIUtils.formatCurrency(portfolioMetrics.totalPaid, portfolioMetrics.currency),
            },
            {
              label: 'Total interest',
              color: 'warning.main',
              value: UIUtils.formatCurrency(
                portfolioMetrics.totalInterestAmount,
                portfolioMetrics.currency
              ),
            },
            { label: 'Loans', value: portfolioMetrics.totalLoans },
          ]}
        />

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
      </PageShell>
    </>
  );
}
