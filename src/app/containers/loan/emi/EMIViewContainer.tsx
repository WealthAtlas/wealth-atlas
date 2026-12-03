import { useLoaded } from '@/app/utils/useLoaded';
import { useCallback, useMemo, useState } from 'react';
import { ILoan } from '../../../../domain/entities/loans/Loan';
import { LoanService } from '../../../../domain/services/LoanService';
import { EMIView } from '../../../components/views/EMIView';

export interface EMIViewContainerProps {
  loan: ILoan;
  emiId: number;
  deleteEMI: (id: number) => void;
}

export function EMIViewContainer({ loan, emiId, deleteEMI }: EMIViewContainerProps) {
  const loanService = useMemo(() => new LoanService(), []);
  const [showTransactionEdit, setShowTransactionEdit] = useState(false);
  const [emi, reload] = useLoaded(
    useCallback(
      async () =>
        (await loanService.getPaymentSchedulesByLoan(loan.id!)).find(row => row.id === emiId),
      [loanService, loan.id, emiId]
    ),
    undefined,
    'Failed to load EMI:'
  );

  return (
    <>
      {emi && (
        <EMIView
          loan={loan}
          emi={emi}
          showTransactionEdit={showTransactionEdit}
          deleteEMI={deleteEMI}
          refresh={reload}
          setShowTransactionEdit={setShowTransactionEdit}
        />
      )}
    </>
  );
}
