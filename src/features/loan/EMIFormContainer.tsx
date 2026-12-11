import { AutoSyncService } from '@/platform/sync/AutoSyncService';
import { Logger } from '@/shared/Logger';
import { useDraft } from '@/ui/useDraft';
import { useSave } from '@/ui/useSave';
import React, { useMemo } from 'react';
import { EMI, IEMI } from './EMI';
import { ILoan } from './Loan';
import { Frequency } from '@/shared/Frequency';
import { LoanService } from './LoanService';
import { EMIFormDialog } from './EMIFormDialog';

export interface EMIFormContainerProps {
  open: boolean;
  loan: ILoan;
  emiToEdit?: EMI | undefined;
  onClose: () => void;
}

export function EMIFormContainer({ open, loan, emiToEdit, onClose }: EMIFormContainerProps) {
  const initialEMI: IEMI = React.useMemo(
    () => ({
      id: emiToEdit?.id || undefined,
      loanId: emiToEdit?.loanId || loan?.id || 0,
      amount: emiToEdit?.amount || 0,
      name: emiToEdit?.name || '',
      frequency: emiToEdit?.frequency || Frequency.MONTHLY,
      startDate: emiToEdit?.startDate || new Date(),
      endDate: emiToEdit ? emiToEdit.endDate : new Date(),
    }),
    [emiToEdit, loan]
  );

  const [emi, setEMI] = useDraft(open, initialEMI);

  const loanService = useMemo(() => new LoanService(), []);

  const { isSubmitting, save } = useSave(onClose, 'EMI schedule');

  const handleSubmit = () =>
    save(async () => {
      const emiEntity = new EMI({
        id: emi.id,
        loanId: emi.loanId!,
        name: emi.name,
        amount: emi.amount,
        frequency: emi.frequency,
        startDate: emi.startDate,
        endDate: emi.endDate,
      });

      if (emiToEdit) {
        await loanService.updateEMI(emiEntity);
      } else {
        await loanService.createEMI(emiEntity);
      }
      // Now, not at the next launch. Suppressed like the startup run: derived rows.
      // The schedule is saved by now, so a failure must not invite a second save.
      await AutoSyncService.withoutScheduling(() => loanService.createEMIPayments()).catch(error =>
        Logger.warn('Could not create the due EMI rows; the next launch will:', error)
      );
    });

  const title = emiToEdit ? 'Edit EMI' : 'Add EMI';

  return (
    <EMIFormDialog
      open={open}
      title={title}
      emi={emi}
      isSubmitting={isSubmitting}
      loan={loan}
      onClose={onClose}
      onSubmit={handleSubmit}
      onEMIChange={setEMI}
    />
  );
}
