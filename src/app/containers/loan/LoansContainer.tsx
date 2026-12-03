import { useNotification } from '@/app/components/providers/NotificationContext';
import { useCurrency } from '@/app/components/providers/CurrencyContext';
import { useLoaded } from '@/app/utils/useLoaded';
import { LoansPage } from '@/app/components/pages/LoansPage';
import { computeLoanPortfolioTotals, LoanService } from '@/domain/services/LoanService';
import { Logger } from '@/domain/utils/Logger';
import React, { useCallback } from 'react';

export function LoansContainer() {
  const { notify } = useNotification();
  const { converter } = useCurrency();
  const [showAddLoan, setShowAddLoan] = React.useState(false);
  const loanService = React.useMemo(() => new LoanService(), []);
  const [loans, loadLoans, isLoading] = useLoaded(
    useCallback(() => loanService.getLoans(), [loanService]),
    [],
    'loans'
  );

  const deleteLoan = useCallback(
    async (id: number) => {
      try {
        await loanService.deleteLoan(id);
        await loadLoans();
      } catch (error) {
        Logger.error('Failed to delete loan:', error);
        notify('Could not delete the loan', 'error');
      }
    },
    [loanService, loadLoans, notify]
  );

  const portfolioMetrics = React.useMemo(
    () => computeLoanPortfolioTotals(loans, converter),
    [loans, converter]
  );

  return (
    <>
      <LoansPage
        isLoading={isLoading}
        loans={loans}
        portfolioMetrics={portfolioMetrics}
        showAddLoan={showAddLoan}
        refresh={loadLoans}
        deleteLoan={deleteLoan}
        setShowAddLoan={setShowAddLoan}
      />
    </>
  );
}
