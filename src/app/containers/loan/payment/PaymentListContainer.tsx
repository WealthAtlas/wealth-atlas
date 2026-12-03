import { useNotification } from '@/app/components/providers/NotificationContext';
import { useLoaded } from '@/app/utils/useLoaded';
import { useCallback, useMemo, useState } from 'react';
import { Loan } from '../../../../domain/entities/loans/Loan';
import { LoanService } from '../../../../domain/services/LoanService';
import { Logger } from '../../../../domain/utils/Logger';
import { PaymentListDialog } from '../../../components/dialogs/PaymentListDialog';

export interface PaymentListContainerProps {
  open: boolean;
  loan: Loan;
  onClose: () => void;
}

export function PaymentListContainer({ open, loan, onClose }: PaymentListContainerProps) {
  const { notify } = useNotification();
  const loanService = useMemo(() => new LoanService(), []);
  const [showAddTransaction, setShowAddTransaction] = useState(false);
  const [payments, reload] = useLoaded(
    useCallback(() => loanService.getPaymentsByLoan(loan.id!), [loanService, loan.id]),
    [],
    'payments'
  );

  // The loan as of the live payment list, so its balance moves as payments are
  // added or removed here rather than only after the dialog closes.
  const currentLoan = useMemo(
    () => new Loan({ ...loan, payments, emis: loan.emis }),
    [loan, payments]
  );

  const deletePayment = useCallback(
    async (id: number) => {
      try {
        await loanService.deletePayment(id);
        await reload();
      } catch (error) {
        Logger.error('Failed to delete payment:', error);
        notify('Could not delete the payment', 'error');
      }
    },
    [loanService, reload, notify]
  );

  return (
    <PaymentListDialog
      open={open}
      loan={currentLoan}
      payments={payments}
      showAddTransaction={showAddTransaction}
      setShowAddTransaction={setShowAddTransaction}
      deletePayment={deletePayment}
      onClose={onClose}
      refresh={reload}
    />
  );
}
