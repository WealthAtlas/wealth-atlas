import { FormDialog } from './FormDialog';
import { AmountField } from './AmountField';
import { formatAmountText } from '@/app/utils/AmountText';
import { validatePayment } from '@/domain/validation/EntityValidators';
import { isValid } from '@/domain/validation/ValidationIssue';
import { getCurrencySymbol } from '@/domain/entities/shared/Currency';
import {
  CalendarToday as CalendarIcon,
  AccountBalance as InvestmentIcon,
} from '@mui/icons-material';
import { Alert, Box, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import { ILoan } from '../../../domain/entities/loans/Loan';
import { IPayment } from '../../../domain/entities/loans/Payment';
import { UIUtils } from '../../utils/UIUtils';

export interface PaymentFormDialogProps {
  open: boolean;
  title: string;
  loan: ILoan;
  payment: IPayment;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: () => void;
  onPaymentChange: (transaction: IPayment) => void;
}

export function PaymentFormDialog({
  open,
  title,
  loan,
  payment,
  isSubmitting,
  onClose,
  onSubmit,
  onPaymentChange,
}: PaymentFormDialogProps) {
  const isFormValid = isValid(validatePayment(payment));

  return (
    <FormDialog
      open={open}
      title={title}
      icon={<InvestmentIcon color="primary" />}
      tag={loan.name}
      canSubmit={isFormValid}
      submitLabel="Add Payment"
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <Stack spacing={3} sx={{ pt: 2 }}>
        {/* Date and Amount Row */}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField
            label="Transaction Date"
            value={UIUtils.formatDateForInput(payment.date)}
            onChange={e =>
              onPaymentChange({
                ...payment,
                date: e.target.value ? new Date(e.target.value) : new Date(),
              })
            }
            type="date"
            InputLabelProps={{ shrink: true }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <CalendarIcon color="action" />
                </InputAdornment>
              ),
            }}
            required
            fullWidth
          />

          <Box flexGrow={1}>
            <AmountField
              label="Total Amount"
              value={payment.amount}
              currency={loan.currency}
              onValueChange={amount => onPaymentChange({ ...payment, amount })}
              helperText="Total amount invested (including fees)"
            />
            {payment.amount > 0 && (
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ ml: 1, mt: 0.5, display: 'block' }}
              >
                Formatted: {getCurrencySymbol(loan.currency)} {formatAmountText(payment.amount)}
              </Typography>
            )}
          </Box>
        </Stack>

        {/* Validation Alert */}
        {!isFormValid && payment.amount > 0 && (
          <Alert severity="warning" variant="outlined">
            Please ensure all required fields are filled correctly.
          </Alert>
        )}
      </Stack>
    </FormDialog>
  );
}
