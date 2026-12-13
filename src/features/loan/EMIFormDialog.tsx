import { FormDialog } from '@/ui/FormDialog';
import { AmountField } from '@/ui/AmountField';
import { UIUtils } from '@/ui/UIUtils';
import { validateEMI } from './EMI';
import { isValid, issueFor } from '@/shared/ValidationIssue';
import { Schedule } from '@mui/icons-material';
import { Alert, Box, Stack, Typography } from '@mui/material';
import { IEMI } from './EMI';
import { ILoan } from './Loan';
import { formatFrequency, formatFrequencyPeriod, Frequency } from '@/shared/Frequency';
import { DateField } from '@/ui/DateField';
import { TextInput } from '@/ui/TextInput';
import { SelectField } from '@/ui/SelectField';
import { ScheduleDurationFields } from '@/ui/ScheduleDurationFields';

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
      submitLabel="Create EMI Schedule"
      submittingLabel="Creating..."
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <Stack spacing={3} sx={{ pt: 2 }}>
        {emi.id !== undefined && (
          <Alert severity="info">
            Changes apply from the next instalment. Past records stay as they are.
          </Alert>
        )}
        {/* EMI Name */}
        <TextInput
          label="EMI Name"
          value={emi.name}
          onChange={e => onEMIChange({ ...emi, name: e.target.value })}
          errorText={issueFor(issues, 'name')}
          placeholder="e.g., Home Loan EMI, Car Loan EMI"
          required
          fullWidth
          helperText="Descriptive name for this EMI schedule"
        />

        {/* Start Date */}
        <DateField
          label="Start Date"
          value={emi.startDate}
          onValueChange={startDate => startDate && onEMIChange({ ...emi, startDate })}
          required
          fullWidth
          helperText="When EMI payments begin"
        />

        {/* Duration: by end date or by number of occurrences */}
        <ScheduleDurationFields
          startDate={emi.startDate}
          endDate={emi.endDate}
          frequency={emi.frequency}
          occurrenceNoun="EMI payments"
          onEndDateChange={endDate => onEMIChange({ ...emi, endDate })}
        />

        {/* Frequency and Amount */}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <SelectField
            label="Payment Frequency"
            value={emi.frequency}
            onValueChange={frequency => onEMIChange({ ...emi, frequency })}
            emptyLabel="Select Frequency"
            options={Object.values(Frequency).map(freq => ({
              value: freq,
              label: formatFrequency(freq),
            }))}
            required
            helperText="How often EMI payments occur"
          />

          <AmountField
            label="EMI Amount"
            value={emi.amount}
            currency={loan.currency}
            errorText={issueFor(issues, 'amount')}
            onValueChange={amount => onEMIChange({ ...emi, amount })}
            helperText="Amount to be paid per EMI"
          />
        </Stack>

        {/* Amount Display Helper */}
        {emi.amount > 0 && (
          <Box sx={{ bgcolor: 'action.hover', p: 2, borderRadius: 1 }}>
            <Typography variant="body2" color="text.secondary" gutterBottom>
              EMI Schedule Summary:
            </Typography>
            <Typography variant="body1" fontWeight="medium">
              {UIUtils.formatCurrency(emi.amount, loan.currency)}{' '}
              {formatFrequencyPeriod(emi.frequency)}
            </Typography>
            {emi.startDate && (
              <Typography variant="body2" color="text.secondary">
                Starting from {UIUtils.formatDateShort(emi.startDate)}
                {emi.endDate && ` until ${UIUtils.formatDateShort(emi.endDate)}`}
              </Typography>
            )}
          </Box>
        )}

        {/* Validation Alert */}
        {!isValid(issues) && (emi.name || emi.amount > 0 || emi.frequency) && (
          <Alert severity="warning" variant="outlined">
            Please fill in all required fields: EMI name, start date, frequency, and amount.
          </Alert>
        )}
      </Stack>
    </FormDialog>
  );
}
