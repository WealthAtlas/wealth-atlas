import { CalendarMonth } from '@mui/icons-material';
import { InputAdornment, Stack, TextField, Typography } from '@mui/material';
import { FormDialog } from '@/ui/FormDialog';
import { Currency, getCurrencySymbol } from '@/shared/Currency';

export interface YearEndValuesFormDialogProps {
  open: boolean;
  assetName: string;
  currency: Currency;
  years: number[];
  /** Typed text per year; blank means no stored value. */
  values: Record<string, string>;
  error: string | undefined;
  isSubmitting: boolean;
  onChange: (year: number, text: string) => void;
  onClose: () => void;
  onSubmit: () => void;
}

export function YearEndValuesFormDialog(props: YearEndValuesFormDialogProps) {
  return (
    <FormDialog
      open={props.open}
      title="Year-end values"
      subtitle="Worth on 31 December of each year. Leave a year blank if you do not know it."
      icon={<CalendarMonth />}
      tag={props.assetName}
      maxWidth="sm"
      isSubmitting={props.isSubmitting}
      canSubmit={props.error === undefined}
      submitLabel="Save"
      actionsDivider
      onClose={props.onClose}
      onSubmit={props.onSubmit}
    >
      <Stack spacing={2}>
        {props.years.map(year => (
          <TextField
            key={year}
            label={`31 Dec ${year}`}
            value={props.values[String(year)] ?? ''}
            onChange={event => {
              // As `AmountField`, but blank stays blank: it removes the year, where 0 is a value.
              if (/^\d*\.?\d{0,2}$/.test(event.target.value))
                props.onChange(year, event.target.value);
            }}
            slotProps={{
              htmlInput: { inputMode: 'decimal' },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    {getCurrencySymbol(props.currency)}
                  </InputAdornment>
                ),
              },
            }}
          />
        ))}
        {props.error && (
          <Typography variant="body2" color="error">
            {props.error}
          </Typography>
        )}
      </Stack>
    </FormDialog>
  );
}
