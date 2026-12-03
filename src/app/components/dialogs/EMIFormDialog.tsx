import { FormDialog } from './FormDialog';
import { AmountField } from './AmountField';
import { formatAmountText } from '@/app/utils/AmountText';
import { UIUtils } from '@/app/utils/UIUtils';
import { validateEMI } from '@/domain/validation/EntityValidators';
import { isValid } from '@/domain/validation/ValidationIssue';
import { getCurrencySymbol } from '@/domain/entities/shared/Currency';
import { Schedule } from '@mui/icons-material';
import { Alert, Box, Stack, TextField, Typography } from '@mui/material';
import { IEMI } from '../../../domain/entities/loans/EMI';
import { ILoan } from '../../../domain/entities/loans/Loan';
import {
  formatFrequency,
  formatFrequencyPeriod,
  Frequency,
} from '../../../domain/entities/shared/Frequency';
import { parseUtcDay } from '@/domain/utils/DateUtils';
import { ScheduleDurationFields } from './ScheduleDurationFields';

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
  const handleFrequencyChange = (value: string) => {
    onEMIChange({
      ...emi,
      frequency: value as Frequency,
    });
  };

  const handleDateChange = (field: 'startDate' | 'endDate', value: string) => {
    onEMIChange({
      ...emi,
      [field]: parseUtcDay(value),
    });
  };

  const handleNameChange = (value: string) => {
    onEMIChange({
      ...emi,
      name: value,
    });
  };

  const isFormValid = isValid(validateEMI(emi));

  return (
    <FormDialog
      open={open}
      title={title}
      icon={<Schedule color="primary" />}
      tag={loan.name}
      canSubmit={isFormValid}
      submitLabel="Create EMI Schedule"
      submittingLabel="Creating..."
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <Stack spacing={3} sx={{ pt: 2 }}>
        {/* EMI Name */}
        <TextField
          label="EMI Name"
          value={emi.name}
          onChange={e => handleNameChange(e.target.value)}
          placeholder="e.g., Home Loan EMI, Car Loan EMI"
          required
          fullWidth
          helperText="Descriptive name for this EMI schedule"
        />

        {/* Start Date */}
        <TextField
          label="Start Date"
          value={UIUtils.formatDateForInput(emi.startDate ?? new Date())}
          onChange={e => handleDateChange('startDate', e.target.value)}
          type="date"
          InputLabelProps={{ shrink: true }}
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
          <TextField
            label="Payment Frequency"
            value={emi.frequency}
            onChange={e => handleFrequencyChange(e.target.value)}
            select
            SelectProps={{ native: true }}
            required
            fullWidth
            helperText="How often EMI payments occur"
          >
            <option value="">Select Frequency</option>
            {Object.values(Frequency).map(freq => (
              <option key={freq} value={freq}>
                {formatFrequency(freq)}
              </option>
            ))}
          </TextField>

          <AmountField
            label="EMI Amount"
            value={emi.amount}
            currency={loan.currency}
            onValueChange={amount => onEMIChange({ ...emi, amount })}
            helperText="Amount to be paid per EMI"
          />
        </Stack>

        {/* Amount Display Helper */}
        {emi.amount > 0 && (
          <Box sx={{ backgroundColor: 'grey.50', p: 2, borderRadius: 1 }}>
            <Typography variant="body2" color="text.secondary" gutterBottom>
              EMI Schedule Summary:
            </Typography>
            <Typography variant="body1" fontWeight="medium">
              {getCurrencySymbol(loan.currency)} {formatAmountText(emi.amount)}{' '}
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
        {!isFormValid && (emi.name || emi.amount > 0 || emi.frequency) && (
          <Alert severity="warning" variant="outlined">
            Please fill in all required fields: EMI name, start date, frequency, and amount.
          </Alert>
        )}
      </Stack>
    </FormDialog>
  );
}
