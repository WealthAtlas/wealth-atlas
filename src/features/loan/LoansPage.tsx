import { PageShell } from '@/ui/PageShell';
import { StatRow } from '@/ui/StatRow';
import { LoanTableView } from './LoanTableView';
import { EmptyState } from '@/ui/EmptyState';
import { UnratedCurrencyAlert } from '@/ui/UnratedCurrencyAlert';
import { Currency } from '@/shared/Currency';
import { Loan } from './Loan';

import { Skeleton } from '@mui/material';
import { UIUtils } from '@/ui/UIUtils';

export interface LoansPageProps {
  isLoading: boolean;
  loans: Loan[];
  portfolioMetrics: {
    totalOutstanding: number;
    totalPaid: number;
    totalInterestAmount: number;
    totalLoans: number;
    currency: Currency;
    unratedCurrencies: Currency[];
  };
  onOpen: (id: number) => void;
  onAdd: () => void;
}

export function LoansPage({ isLoading, loans, portfolioMetrics, onOpen, onAdd }: LoansPageProps) {
  return (
    <PageShell title="Loans" primaryAction={{ label: 'Add loan', onClick: onAdd }}>
      <StatRow
        stats={[
          {
            label: 'Outstanding principal',
            value: UIUtils.formatCompact(
              portfolioMetrics.totalOutstanding,
              portfolioMetrics.currency
            ),
          },
          {
            label: 'Paid so far',
            value: UIUtils.formatCompact(portfolioMetrics.totalPaid, portfolioMetrics.currency),
          },
          {
            label: 'Total interest',
            color: 'warning.main',
            value: loans.some(loan => loan.hasInterestRate())
              ? UIUtils.formatCompact(
                  portfolioMetrics.totalInterestAmount,
                  portfolioMetrics.currency
                )
              : '—',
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
        <EmptyState title="No loans yet" actionLabel="Add loan" onAction={onAdd}>
          Add a loan and its EMI schedule to see what you owe and what it costs.
        </EmptyState>
      )}
    </PageShell>
  );
}
