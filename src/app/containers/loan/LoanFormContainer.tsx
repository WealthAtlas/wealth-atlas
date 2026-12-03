import { useDraft } from '@/app/utils/useDraft';
import { useSave } from '@/app/utils/useSave';
import { useCurrency } from '@/app/components/providers/CurrencyContext';
import { LoanFormDialog } from '@/app/components/dialogs/LoanFormDialog';
import { ILoan, Loan } from '@/domain/entities/loans/Loan';
import { LoanService } from '@/domain/services/LoanService';
import React from 'react';

export interface LoanFormContainerProps {
  open: boolean;
  loanToEdit: Loan | undefined;
  onClose: () => void;
}

export function LoanFormContainer({ open, loanToEdit, onClose }: LoanFormContainerProps) {
  const { baseCurrency, currencies } = useCurrency();
  const initialLoan: ILoan = React.useMemo(
    () => ({
      id: loanToEdit?.id,
      name: loanToEdit?.name || '',
      description: loanToEdit?.description || '',
      principalAmount: loanToEdit?.principalAmount || 0,
      currency: loanToEdit?.currency || baseCurrency,
      startDate: loanToEdit?.startDate || new Date(),
    }),
    [loanToEdit, baseCurrency]
  );

  const [loan, setLoan] = useDraft(open, initialLoan);
  const loanService = React.useMemo(() => new LoanService(), []);

  const { isSubmitting, save } = useSave(onClose, 'loan');

  const title = loanToEdit ? 'Edit Loan' : 'Add New Loan';

  return (
    <LoanFormDialog
      currencies={currencies}
      open={open}
      title={title}
      loan={loan}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={() =>
        save(async () => {
          // The draft row, never a `Loan`: an entity's own `payments`/`emis`
          // arrays would be written into the loan row (see LoanRepository).
          if (loanToEdit) {
            await loanService.updateLoan(loan);
          } else {
            await loanService.createLoan(loan);
          }
        })
      }
      onLoanChange={function (loan: ILoan): void {
        setLoan(loan);
      }}
    />
  );
}
