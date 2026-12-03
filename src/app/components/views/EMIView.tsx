import { AccountBalance } from '@mui/icons-material';
import { ILoan } from '../../../domain/entities/loans/Loan';
import { EMI } from '../../../domain/entities/loans/EMI';
import { EMIFormContainer } from '../../containers/loan/emi/EMIFormContainer';
import { ScheduleRowView } from './ScheduleRowView';

export interface EMIViewProps {
  loan: ILoan;
  emi: EMI;
  showTransactionEdit: boolean;
  setShowTransactionEdit: (show: boolean) => void;
  deleteEMI: (id: number) => void;
  refresh: () => void;
}

export function EMIView({
  loan,
  emi,
  showTransactionEdit,
  setShowTransactionEdit,
  deleteEMI,
  refresh,
}: EMIViewProps) {
  return (
    <>
      {showTransactionEdit && (
        <EMIFormContainer
          open={showTransactionEdit}
          loan={loan}
          emiToEdit={emi}
          onClose={() => {
            setShowTransactionEdit(false);
            refresh();
          }}
        />
      )}
      <ScheduleRowView
        noun="EMI"
        icon={<AccountBalance fontSize="small" color="primary" />}
        title={emi.name}
        schedule={emi}
        amount={emi.amount}
        currency={loan.currency}
        onEdit={() => setShowTransactionEdit(true)}
        onDelete={() => deleteEMI(emi.id!)}
      />
    </>
  );
}
