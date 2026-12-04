import { PageShell } from '@/ui/PageShell';
import { StatRow } from '@/ui/StatRow';
import { LoanTableView } from '@/app/components/views/LoanTableView';
import { EmptyState } from '@/ui/EmptyState';
import { UnratedCurrencyAlert } from '@/ui/UnratedCurrencyAlert';
import { Currency } from '@/shared/Currency';
import { Loan } from '@/domain/entities/loans/Loan';

import { Skeleton } from '@mui/material';
import { LoanFormContainer } from '../../containers/loan/LoanFormContainer';
import { UIUtils } from '@/ui/UIUtils';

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
  onOpen: (id: number) => void;
  setShowAddLoan: (show: boolean) => void;
}

export function LoansPage({
  isLoading,
  loans,
  showAddLoan,
  portfolioMetrics,
  refresh,
  onOpen,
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

        {isLoading ? (
          <Skeleton variant="rounded" height={240} sx={{ borderRadius: 3 }} />
        ) : (
          loans.length > 0 && <LoanTableView loans={loans} onOpen={onOpen} />
        )}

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
