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
import { inputLocale } from '@/ui/AmountText';
import { NumberField } from '@/ui/NumberField';
import { Text } from '@/ui/Text';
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
      <Grid container spacing={2}>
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

        <Grid size={12}>
          <Text kind="subtitle">From your latest statement</Text>
          <Text kind="hint">
            Optional. Needed after a prepayment or a change of rate, when the EMIs no longer show
            what you owe. Enter a new one after each change of rate.
          </Text>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <DateField
            label="Statement date"
            value={loan.statementDate}
            onValueChange={statementDate => onLoanChange({ ...loan, statementDate })}
            fullWidth
            errorText={issueFor(issues, 'statementDate')}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <NumberField
            label="Principal outstanding"
            decimals={2}
            locale={inputLocale(loan.currency)}
            value={loan.statementBalance}
            onValueChange={statementBalance => onLoanChange({ ...loan, statementBalance })}
            errorText={issueFor(issues, 'statementBalance')}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <NumberField
            label="Interest rate"
            decimals={2}
            suffix="%"
            value={loan.statementRate}
            onValueChange={statementRate => onLoanChange({ ...loan, statementRate })}
            errorText={issueFor(issues, 'statementRate')}
          />
        </Grid>
      </Grid>
    </FormDialog>
  );
}
