import { FormDialog } from '@/ui/FormDialog';
import { AmountField } from '@/ui/AmountField';
import { formatAmountText } from '@/ui/AmountText';
import { validatePayment } from './Payment';
import { isValid } from '@/shared/ValidationIssue';
import { getCurrencySymbol } from '@/shared/Currency';
import { AccountBalance as InvestmentIcon } from '@mui/icons-material';
import { Alert, Box, Stack, Typography } from '@mui/material';
import { ILoan } from './Loan';
import { IPayment } from './Payment';
import { DateField } from '@/ui/DateField';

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
          <DateField
            label="Date paid"
            value={payment.date}
            onValueChange={date => date && onPaymentChange({ ...payment, date })}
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
