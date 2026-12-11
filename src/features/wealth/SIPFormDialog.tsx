import { FormDialog } from '@/ui/FormDialog';
import { AmountField } from '@/ui/AmountField';
import { formatAmountText } from '@/ui/AmountText';
import { UIUtils } from '@/ui/UIUtils';
import { validateSIP } from './EntityValidators';
import { isValid, issueFor } from '@/shared/ValidationIssue';
import { getCurrencySymbol } from '@/shared/Currency';
import { TrendingUp } from '@mui/icons-material';
import { Alert, Box, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { IAsset } from './Asset';
import { ISIP } from './SIP';
import { formatFrequency, formatFrequencyPeriod, Frequency } from '@/shared/Frequency';
import { parseUtcDay } from '@/shared/DateUtils';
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
  const handleDateChange = (field: 'startDate' | 'endDate', value: string) => {
    onSIPChange({
      ...sip,
      [field]: parseUtcDay(value),
    });
  };

  const issues = validateSIP(sip);

  return (
    <FormDialog
      open={open}
      title={title}
      icon={<TrendingUp color="primary" />}
      tag={asset.name}
      canSubmit={isValid(issues)}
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
        <TextField
          label="Start Date"
          value={UIUtils.formatDateForInput(sip.startDate)}
          onChange={e => handleDateChange('startDate', e.target.value)}
          type="date"
          InputLabelProps={{ shrink: true }}
          required
          fullWidth
          error={!!issueFor(issues, 'startDate')}
          helperText={issueFor(issues, 'startDate') ?? 'When the investments begin'}
        />

        {/* Duration: by end date or by number of occurrences */}
        <ScheduleDurationFields
          startDate={sip.startDate}
          endDate={sip.endDate}
          frequency={sip.frequency}
          occurrenceNoun="investments"
          endDateError={issueFor(issues, 'endDate')}
          onEndDateChange={endDate => onSIPChange({ ...sip, endDate })}
        />

        {/* Frequency */}
        <TextField
          label="Investment Frequency"
          value={sip.frequency}
          onChange={e => onSIPChange({ ...sip, frequency: e.target.value as Frequency })}
          select
          required
          fullWidth
          error={!!issueFor(issues, 'frequency')}
          helperText={issueFor(issues, 'frequency') ?? 'How often to invest'}
        >
          {Object.values(Frequency).map(freq => (
            <MenuItem key={freq} value={freq}>
              {formatFrequency(freq)}
            </MenuItem>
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
            type="number"
            value={sip.quantity || ''}
            onChange={e =>
              onSIPChange({ ...sip, quantity: parseFloat(e.target.value) || undefined })
            }
            inputProps={{ min: 0, step: 'any' }}
            fullWidth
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
              {getCurrencySymbol(asset.currency)} {formatAmountText(sip.price)}{' '}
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
