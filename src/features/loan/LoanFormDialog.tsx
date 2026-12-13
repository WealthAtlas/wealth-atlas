import { FormDialog } from '@/ui/FormDialog';
import { validateLoan } from './Loan';
import { isValid, issueFor } from '@/shared/ValidationIssue';
import { Currency } from '@/shared/Currency';
import { ILoan } from './Loan';
import { Save } from '@mui/icons-material';
import { Grid } from '@mui/material';
import { TextInput } from '@/ui/TextInput';
import { CurrencySelect } from '@/ui/CurrencySelect';
import { DateField } from '@/ui/DateField';
import { AmountField } from '@/ui/AmountField';

export interface LoanFormDialogProps {
  open: boolean;
  title: string;
  loan: ILoan;
  /** Codes the user has configured; the picker offers these. */
  currencies: Currency[];
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: () => void;
  onLoanChange: (loan: ILoan) => void;
}

export function LoanFormDialog({
  open,
  title,
  currencies,
  loan,
  isSubmitting,
  onClose,
  onSubmit,
  onLoanChange,
}: LoanFormDialogProps) {
  const issues = validateLoan(loan);

  return (
    <FormDialog
      open={open}
      title={title}
      canSubmit={isValid(issues)}
      issues={issues}
      submitLabel="Save"
      submitIcon={<Save />}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <Grid container spacing={2} sx={{ mt: 1 }}>
        <Grid size={12}>
          <TextInput
            label="Loan Name"
            value={loan.name}
            onChange={e => onLoanChange({ ...loan, name: e.target.value })}
            fullWidth
            required
            errorText={issueFor(issues, 'name')}
          />
        </Grid>

        <Grid size={12}>
          <TextInput
            label="Description"
            value={loan.description}
            onChange={e => onLoanChange({ ...loan, description: e.target.value })}
            fullWidth
            multiline
            rows={2}
          />
        </Grid>

        <Grid size={{ xs: 12, sm: 6 }}>
          <AmountField
            label="Principal Amount"
            value={loan.principalAmount}
            currency={loan.currency}
            onValueChange={principalAmount => onLoanChange({ ...loan, principalAmount })}
            errorText={issueFor(issues, 'principalAmount')}
          />
        </Grid>

        <Grid size={{ xs: 12, sm: 6 }}>
          <CurrencySelect
            required
            value={loan.currency}
            currencies={currencies}
            onValueChange={currency => onLoanChange({ ...loan, currency })}
          />
        </Grid>

        <Grid size={{ xs: 12, sm: 6 }}>
          <DateField
            label="Start Date"
            value={loan.startDate}
            onValueChange={startDate => startDate && onLoanChange({ ...loan, startDate })}
            fullWidth
            required
            errorText={issueFor(issues, 'startDate')}
          />
        </Grid>
      </Grid>
    </FormDialog>
  );
}
