import { useCurrency } from '@/app/components/providers/CurrencyContext';
import { useLoaded } from '@/app/utils/useLoaded';
import { LoansPage } from '@/app/components/pages/LoansPage';
import { computeLoanPortfolioTotals, LoanService } from '@/domain/services/LoanService';
import React, { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

export function LoansContainer() {
  const navigate = useNavigate();
  const { converter } = useCurrency();
  const [showAddLoan, setShowAddLoan] = React.useState(false);
  const loanService = React.useMemo(() => new LoanService(), []);
  const [loans, loadLoans, isLoading] = useLoaded(
    useCallback(() => loanService.getLoans(), [loanService]),
    [],
    'loans'
  );

  // Most owed first, compared in the base currency; a paid-off loan sinks to the bottom.
  const sortedLoans = React.useMemo(() => {
    const owed = (loan: (typeof loans)[number]) =>
      converter.toBase(loan.getOutstandingPrincipal(), loan.currency);
    return [...loans].sort((a, b) => owed(b) - owed(a));
  }, [loans, converter]);

  const portfolioMetrics = React.useMemo(
    () => computeLoanPortfolioTotals(loans, converter),
    [loans, converter]
  );

  return (
    <>
      <LoansPage
        isLoading={isLoading}
        loans={sortedLoans}
        portfolioMetrics={portfolioMetrics}
        showAddLoan={showAddLoan}
        refresh={loadLoans}
        onOpen={id => navigate(`/loans/${id}`)}
        setShowAddLoan={setShowAddLoan}
      />
    </>
  );
}
