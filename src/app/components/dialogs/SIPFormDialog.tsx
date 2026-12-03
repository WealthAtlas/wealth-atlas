import { FormDialog } from './FormDialog';
import { AmountField } from './AmountField';
import { formatAmountText } from '@/app/utils/AmountText';
import { UIUtils } from '@/app/utils/UIUtils';
import { validateSIP } from '@/domain/validation/EntityValidators';
import { isValid } from '@/domain/validation/ValidationIssue';
import { getCurrencySymbol } from '@/domain/entities/shared/Currency';
import { TrendingUp } from '@mui/icons-material';
import { Alert, Box, Stack, TextField, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import { IAsset } from '../../../domain/entities/assets/Asset';
import { ISIP } from '../../../domain/entities/assets/SIP';
import {
  formatFrequency,
  formatFrequencyPeriod,
  Frequency,
} from '../../../domain/entities/shared/Frequency';
import { parseUtcDay } from '@/domain/utils/DateUtils';
import { ScheduleDurationFields } from './ScheduleDurationFields';

export interface SIPFormDialogProps {
  open: boolean;
  title: string;
  asset: IAsset;
  sip: ISIP;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: () => void;
  onSIPChange: (sip: ISIP) => void;
}

export function SIPFormDialog({
  open,
  title,
  asset,
  sip,
  isSubmitting,
  onClose,
  onSubmit,
  onSIPChange,
}: SIPFormDialogProps) {
  const [formattedQuantity, setFormattedQuantity] = useState<string>('');

  // Format quantity for display
  const formatDisplayQuantity = (value: number): string => {
    if (value === 0) return '';
    // For quantities, we might want more precision or different formatting
    return value.toString();
  };

  // Parse display quantity to number
  const parseDisplayQuantity = (value: string): number => {
    const cleaned = value.replace(/[^\d.]/g, '');
    const parsed = parseFloat(cleaned);
    return isNaN(parsed) ? 0 : parsed;
  };

  // Sync formatted values with SIP data
  useEffect(() => {
    if (sip.quantity && sip.quantity > 0) {
      setFormattedQuantity(formatDisplayQuantity(sip.quantity));
    } else {
      setFormattedQuantity('');
    }
  }, [sip.quantity]);

  const handleQuantityChange = (value: string) => {
    // Allow only numbers and decimal point
    if (value === '' || /^\d*\.?\d*$/.test(value)) {
      setFormattedQuantity(value);
      const numericValue = parseDisplayQuantity(value);
      onSIPChange({
        ...sip,
        quantity: numericValue > 0 ? numericValue : undefined,
      });
    }
  };

  const handleQuantityBlur = () => {
    // Format on blur for consistent display
    if (formattedQuantity && sip.quantity && sip.quantity > 0) {
      setFormattedQuantity(formatDisplayQuantity(sip.quantity));
    }
  };

  const handleFrequencyChange = (value: string) => {
    onSIPChange({
      ...sip,
      frequency: value as Frequency,
    });
  };

  const handleDateChange = (field: 'startDate' | 'endDate', value: string) => {
    onSIPChange({
      ...sip,
      [field]: parseUtcDay(value),
    });
  };

  const isFormValid = isValid(validateSIP(sip));

  return (
    <FormDialog
      open={open}
      title={title}
      icon={<TrendingUp color="primary" />}
      tag={asset.name}
      canSubmit={isFormValid}
      submitLabel="Create SIP"
      actionsDivider
      submittingLabel="Creating..."
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <Stack spacing={3} sx={{ pt: 2 }}>
        {/* Start Date */}
        <TextField
          label="Start Date"
          value={UIUtils.formatDateForInput(sip.startDate ?? new Date())}
          onChange={e => handleDateChange('startDate', e.target.value)}
          type="date"
          InputLabelProps={{ shrink: true }}
          required
          fullWidth
          helperText="When SIP investments begin"
        />

        {/* Duration: by end date or by number of occurrences */}
        <ScheduleDurationFields
          startDate={sip.startDate}
          endDate={sip.endDate}
          frequency={sip.frequency}
          occurrenceNoun="investments"
          onEndDateChange={endDate => onSIPChange({ ...sip, endDate })}
        />

        {/* Frequency */}
        <TextField
          label="Investment Frequency"
          value={sip.frequency}
          onChange={e => handleFrequencyChange(e.target.value)}
          select
          SelectProps={{ native: true }}
          required
          fullWidth
          helperText="How often to invest"
        >
          <option value="">Select Frequency</option>
          {Object.values(Frequency).map(freq => (
            <option key={freq} value={freq}>
              {formatFrequency(freq)}
            </option>
          ))}
        </TextField>

        {/* Investment Amount and Quantity */}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <AmountField
            label="Investment Amount"
            value={sip.price}
            currency={asset.currency}
            onValueChange={price => onSIPChange({ ...sip, price })}
            helperText="Amount to invest per period"
          />

          <TextField
            label="Quantity (Optional)"
            value={formattedQuantity}
            onChange={e => handleQuantityChange(e.target.value)}
            onBlur={handleQuantityBlur}
            type="text"
            inputProps={{
              inputMode: 'decimal',
              pattern: '[0-9]*\\.?[0-9]*',
              style: { fontSize: '1.1rem', fontWeight: '500', textAlign: 'right' },
            }}
            fullWidth
            helperText="Specific quantity to purchase (if applicable)"
          />
        </Stack>

        {/* Investment Summary */}
        {sip.price > 0 && (
          <Box sx={{ backgroundColor: 'grey.50', p: 2, borderRadius: 1 }}>
            <Typography variant="body2" color="text.secondary" gutterBottom>
              SIP Schedule Summary:
            </Typography>
            <Typography variant="body1" fontWeight="medium">
              {getCurrencySymbol(asset.currency)} {formatAmountText(sip.price)}{' '}
              {formatFrequencyPeriod(sip.frequency)}
              {sip.quantity && ` (${formatDisplayQuantity(sip.quantity)} units)`}
            </Typography>
            {sip.startDate && (
              <Typography variant="body2" color="text.secondary">
                Starting from {UIUtils.formatDateShort(sip.startDate)}
                {sip.endDate && ` until ${UIUtils.formatDateShort(sip.endDate)}`}
              </Typography>
            )}
          </Box>
        )}

        {/* Validation Alert */}
        {!isFormValid && (sip.price > 0 || sip.frequency) && (
          <Alert severity="warning" variant="outlined">
            Please fill in all required fields: start date, frequency, and investment amount.
          </Alert>
        )}
      </Stack>
    </FormDialog>
  );
}
