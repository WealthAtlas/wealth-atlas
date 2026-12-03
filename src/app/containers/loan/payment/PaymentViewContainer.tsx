import { useLoaded } from '@/app/utils/useLoaded';
import { useCallback, useMemo, useState } from 'react';
import { ILoan } from '../../../../domain/entities/loans/Loan';
import { LoanService } from '../../../../domain/services/LoanService';
import { PaymentView } from '../../../components/views/PaymentView';

export interface PaymentViewContainerProps {
  loan: ILoan;
  paymentId: number;
  deletePayment: (id: number) => void;
}

export function PaymentViewContainer({
  loan,
  paymentId,
  deletePayment,
}: PaymentViewContainerProps) {
  const loanService = useMemo(() => new LoanService(), []);
  const [showTransactionEdit, setShowTransactionEdit] = useState(false);
  const [payment, reload] = useLoaded(
    useCallback(
      async () => (await loanService.getPaymentsByLoan(loan.id!)).find(row => row.id === paymentId),
      [loanService, loan.id, paymentId]
    ),
    undefined,
    'Failed to load payment:'
  );

  return (
    <>
      {payment && (
        <PaymentView
          loan={loan}
          payment={payment}
          showTransactionEdit={showTransactionEdit}
          deletePayment={deletePayment}
          refresh={reload}
          setShowTransactionEdit={setShowTransactionEdit}
        />
      )}
    </>
  );
}
