import { NumberField } from '@/ui/NumberField';
import { FormDialog } from '@/ui/FormDialog';
import { AmountField } from '@/ui/AmountField';
import { UIUtils } from '@/ui/UIUtils';
import { validateSIP } from './EntityValidators';
import { isValid, issueFor } from '@/shared/ValidationIssue';
import { TrendingUp } from '@mui/icons-material';
import { Alert, Box, Stack, Typography } from '@mui/material';
import { SelectField } from '@/ui/SelectField';
import { IAsset } from './Asset';
import { ISIP } from './SIP';
import { formatFrequency, formatFrequencyPeriod, Frequency } from '@/shared/Frequency';
import { DateField } from '@/ui/DateField';
import { ScheduleDurationFields } from '@/ui/ScheduleDurationFields';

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
  const issues = validateSIP(sip);

  return (
    <FormDialog
      open={open}
      title={title}
      icon={<TrendingUp color="primary" />}
      tag={asset.name}
      canSubmit={isValid(issues)}
      issues={issues}
      submitLabel="Save"
      actionsDivider
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <Stack spacing={3} sx={{ pt: 2 }}>
        {sip.id !== undefined && (
          <Alert severity="info">
            Changes apply from the next instalment. Past records stay as they are.
          </Alert>
        )}
        {/* Start Date */}
        <DateField
          label="Start Date"
          value={sip.startDate}
          onValueChange={startDate => startDate && onSIPChange({ ...sip, startDate })}
          required
          fullWidth
          errorText={issueFor(issues, 'startDate')}
          helperText="When the investments begin"
        />

        {/* Duration: by end date or by number of occurrences */}
        <ScheduleDurationFields
          startDate={sip.startDate}
          endDate={sip.endDate}
          frequency={sip.frequency}
          occurrenceNoun="investments"
          errorText={issueFor(issues, 'endDate')}
          onEndDateChange={endDate => onSIPChange({ ...sip, endDate })}
        />

        {/* Frequency */}
        <SelectField
          label="Investment Frequency"
          value={sip.frequency}
          onValueChange={frequency => onSIPChange({ ...sip, frequency })}
          options={Object.values(Frequency).map(freq => ({
            value: freq,
            label: formatFrequency(freq),
          }))}
          required
          errorText={issueFor(issues, 'frequency')}
          helperText="How often to invest"
        />

        {/* Investment Amount and Quantity */}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <AmountField
            label="Investment Amount"
            value={sip.price}
            currency={asset.currency}
            onValueChange={price => onSIPChange({ ...sip, price })}
            helperText="Amount to invest per period"
          />

          <NumberField
            label="Quantity (Optional)"
            decimals={6}
            value={sip.quantity}
            onValueChange={quantity => onSIPChange({ ...sip, quantity: quantity || undefined })}
            helperText="Units bought each time, if fixed"
          />
        </Stack>

        {/* Investment Summary */}
        {sip.price > 0 && (
          <Box sx={{ bgcolor: 'action.hover', p: 2, borderRadius: 1 }}>
            <Typography variant="body2" color="text.secondary" gutterBottom>
              Schedule summary:
            </Typography>
            <Typography variant="body1" fontWeight="medium">
              {UIUtils.formatCurrency(sip.price, asset.currency)}{' '}
              {formatFrequencyPeriod(sip.frequency)}
              {sip.quantity && ` (${sip.quantity} units)`}
            </Typography>
            {sip.startDate && (
              <Typography variant="body2" color="text.secondary">
                Starting from {UIUtils.formatDateShort(sip.startDate)}
                {sip.endDate && ` until ${UIUtils.formatDateShort(sip.endDate)}`}
              </Typography>
            )}
          </Box>
        )}
      </Stack>
    </FormDialog>
  );
}
