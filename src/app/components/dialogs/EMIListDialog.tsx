import { EMI } from '../../../domain/entities/loans/EMI';
import { ILoan } from '../../../domain/entities/loans/Loan';
import { EMIFormContainer } from '../../containers/loan/emi/EMIFormContainer';
import { EMIViewContainer } from '../../containers/loan/emi/EMIViewContainer';

import { RecordListDialog } from './RecordListDialog';
import { ScheduleTable } from './ScheduleTable';

export interface EMIListDialogProps {
  open: boolean;
  loan: ILoan;
  emis: EMI[];
  showAddTransaction: boolean;
  setShowAddTransaction: (show: boolean) => void;
  deleteEMI: (id: number) => void;
  refresh: () => void;
  onClose: () => void;
}

export function EMIListDialog({
  open,
  loan,
  emis,
  showAddTransaction,
  setShowAddTransaction,
  deleteEMI,
  refresh,
  onClose,
}: EMIListDialogProps) {
  return (
    <>
      {showAddTransaction && (
        <EMIFormContainer
          open={showAddTransaction}
          loan={loan}
          emiToEdit={undefined}
          onClose={() => {
            setShowAddTransaction(false);
            refresh();
          }}
        />
      )}
      <RecordListDialog
        open={open}
        title={`EMI Schedules - ${loan.name}`}
        addLabel="Add EMI"
        isEmpty={emis.length === 0}
        emptyTitle="No EMI schedules found"
        emptyText="Start tracking your loan payments by adding your first EMI schedule."
        emptyAddLabel="Add First EMI"
        onAdd={() => setShowAddTransaction(true)}
        onClose={onClose}
      >
        <ScheduleTable noun="EMI" count={emis.length}>
          {emis.map(emi => (
            <EMIViewContainer key={emi.id!} loan={loan} emiId={emi.id!} deleteEMI={deleteEMI} />
          ))}
        </ScheduleTable>
      </RecordListDialog>
    </>
  );
}
