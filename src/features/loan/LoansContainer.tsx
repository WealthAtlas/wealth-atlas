import { useCurrency } from '@/ui/CurrencyContext';
import { useLoaded } from '@/ui/useLoaded';
import { LoanFormContainer } from './LoanFormContainer';
import { LoansPage } from './LoansPage';
import { computeLoanPortfolioTotals, LoanService } from './LoanService';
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
        onOpen={id => navigate(`/loans/${id}`)}
        onAdd={() => setShowAddLoan(true)}
      />
      <LoanFormContainer
        open={showAddLoan}
        loanToEdit={undefined}
        onClose={() => {
          setShowAddLoan(false);
          void loadLoans();
        }}
      />
    </>
  );
}
