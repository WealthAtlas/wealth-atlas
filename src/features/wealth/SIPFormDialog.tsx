import { NumberField } from '@/ui/NumberField';
import { FormDialog } from '@/ui/FormDialog';
import { AmountField } from '@/ui/AmountField';
import { UIUtils } from '@/ui/UIUtils';
import { ScheduleFields } from '@/ui/ScheduleFields';
import { validateSIP } from './EntityValidators';
import { isValid, issueFor } from '@/shared/ValidationIssue';
import { TrendingUp } from '@mui/icons-material';
import { Stack } from '@mui/material';
import { IAsset } from './Asset';
import { ISIP } from './SIP';
import { formatFrequencyPeriod } from '@/shared/Frequency';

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
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <ScheduleFields
        schedule={sip}
        occurrenceNoun="investments"
        issues={issues}
        onChange={patch => onSIPChange({ ...sip, ...patch })}
        summary={
          sip.price > 0
            ? `${UIUtils.formatCurrency(sip.price, asset.currency)} ${formatFrequencyPeriod(sip.frequency)}${sip.quantity ? ` (${sip.quantity} units)` : ''}`
            : undefined
        }
      >
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <AmountField
            label="Amount"
            value={sip.price}
            currency={asset.currency}
            errorText={issueFor(issues, 'price')}
            onValueChange={price => onSIPChange({ ...sip, price })}
            helperText="Invested each time"
          />
          <NumberField
            label="Quantity (Optional)"
            decimals={6}
            value={sip.quantity}
            onValueChange={quantity => onSIPChange({ ...sip, quantity: quantity || undefined })}
            helperText="Units bought each time, if fixed"
          />
        </Stack>
      </ScheduleFields>
    </FormDialog>
  );
}
