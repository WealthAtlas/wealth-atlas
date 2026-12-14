import { FormDialog } from '@/ui/FormDialog';
import { AmountField } from '@/ui/AmountField';
import { UIUtils } from '@/ui/UIUtils';
import { ScheduleFields } from '@/ui/ScheduleFields';
import { IEMI, validateEMI } from './EMI';
import { isValid, issueFor } from '@/shared/ValidationIssue';
import { Schedule } from '@mui/icons-material';
import { ILoan } from './Loan';
import { formatFrequencyPeriod } from '@/shared/Frequency';

export interface EMIFormDialogProps {
  open: boolean;
  title: string;
  loan: ILoan;
  emi: IEMI;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: () => void;
  onEMIChange: (emi: IEMI) => void;
}

export function EMIFormDialog({
  open,
  title,
  loan,
  emi,
  isSubmitting,
  onClose,
  onSubmit,
  onEMIChange,
}: EMIFormDialogProps) {
  const issues = validateEMI(emi);

  return (
    <FormDialog
      open={open}
      title={title}
      icon={<Schedule color="primary" />}
      tag={loan.name}
      canSubmit={isValid(issues)}
      issues={issues}
      submitLabel="Save"
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <ScheduleFields
        schedule={emi}
        occurrenceNoun="EMI payments"
        issues={issues}
        onChange={patch => onEMIChange({ ...emi, ...patch })}
        summary={
          emi.amount > 0
            ? `${UIUtils.formatCurrency(emi.amount, loan.currency)} ${formatFrequencyPeriod(emi.frequency)}`
            : undefined
        }
      >
        <AmountField
          label="Amount"
          value={emi.amount}
          currency={loan.currency}
          errorText={issueFor(issues, 'amount')}
          onValueChange={amount => onEMIChange({ ...emi, amount })}
          helperText="Paid each time"
        />
      </ScheduleFields>
    </FormDialog>
  );
}
