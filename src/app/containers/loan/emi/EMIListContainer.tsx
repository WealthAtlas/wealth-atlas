import { useConfirmDelete } from '@/app/utils/useConfirmDelete';
import { useNotification } from '@/app/components/providers/NotificationContext';
import { useLoaded } from '@/app/utils/useLoaded';
import { useCallback, useMemo, useState } from 'react';
import { ILoan } from '../../../../domain/entities/loans/Loan';
import { LoanService } from '../../../../domain/services/LoanService';
import { Logger } from '../../../../domain/utils/Logger';
import { EMIListDialog } from '../../../components/dialogs/EMIListDialog';

export interface EMIListContainerProps {
  open: boolean;
  loan: ILoan;
  onClose: () => void;
}

export function EMIListContainer({ open, loan, onClose }: EMIListContainerProps) {
  const { notify } = useNotification();
  const loanService = useMemo(() => new LoanService(), []);
  const [showAddTransaction, setShowAddTransaction] = useState(false);
  const [emis, reload] = useLoaded(
    useCallback(() => loanService.getPaymentSchedulesByLoan(loan.id!), [loanService, loan.id]),
    [],
    'EMIs'
  );

  const deleteEMI = useCallback(
    async (id: number) => {
      try {
        await loanService.deletePaymentSchedule(id);
        await reload();
      } catch (error) {
        Logger.error('Failed to delete EMI:', error);
        notify('Could not delete the EMI', 'error');
      }
    },
    [loanService, reload, notify]
  );

  const [confirmDelete, confirmDialog] = useConfirmDelete();
  const confirmDeleteEMI = useCallback(
    (id: number) =>
      confirmDelete(
        'Delete this EMI and its history?',
        'Every payment this EMI has generated is deleted with it. To stop future instalments and keep the history, edit the EMI and set an end date instead.',
        () => void deleteEMI(id)
      ),
    [confirmDelete, deleteEMI]
  );

  return (
    <>
      <EMIListDialog
        open={open}
        loan={loan}
        emis={emis}
        showAddTransaction={showAddTransaction}
        setShowAddTransaction={setShowAddTransaction}
        deleteEMI={confirmDeleteEMI}
        onClose={onClose}
        refresh={reload}
      />
      {confirmDialog}
    </>
  );
}
