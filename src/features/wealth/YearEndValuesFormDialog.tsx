import { Text } from '@/ui/Text';
import { NumberField } from '@/ui/NumberField';
import { inputLocale } from '@/ui/AmountText';
import { CalendarMonth } from '@mui/icons-material';
import { Stack } from '@mui/material';
import { FormDialog } from '@/ui/FormDialog';
import { Currency, getCurrencySymbol } from '@/shared/Currency';
import { formatUnits } from '@/shared/NumberFormat';

export interface YearEndValuesFormDialogProps {
  open: boolean;
  assetName: string;
  currency: Currency;
  years: number[];
  /** Typed text per year; blank means no stored value. */
  values: Record<string, string>;
  /** Units held on each 31 Dec; undefined for an asset that does not record units. */
  units: Record<string, number | undefined>;
  /** Price per unit typed per year; while set, that year's value follows it. */
  prices: Record<string, number | undefined>;
  error: string | undefined;
  isSubmitting: boolean;
  onChange: (year: number, text: string) => void;
  onPriceChange: (year: number, price: number | undefined) => void;
  onClose: () => void;
  onSubmit: () => void;
}

export function YearEndValuesFormDialog(props: YearEndValuesFormDialogProps) {
  return (
    <FormDialog
      open={props.open}
      title="Year-end values"
      subtitle="Worth on 31 December of each year, or that day's price per unit. Leave a year blank if you do not know it."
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
        {props.years.map(year => {
          const units = props.units[String(year)];
          const price = props.prices[String(year)];
          return (
            <Stack key={year} direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              {!!units && (
                <NumberField
                  label={`Price per unit, 31 Dec ${year}`}
                  decimals={4}
                  locale={inputLocale(props.currency)}
                  prefix={getCurrencySymbol(props.currency)}
                  value={price}
                  onValueChange={value => props.onPriceChange(year, value)}
                  helperText={`× ${formatUnits(units)} units held. The price that day, not a split-adjusted one`}
                  fullWidth
                />
              )}
              <NumberField
                label={`31 Dec ${year}`}
                decimals={2}
                locale={inputLocale(props.currency)}
                prefix={getCurrencySymbol(props.currency)}
                value={props.values[String(year)] ? Number(props.values[String(year)]) : undefined}
                disabled={price !== undefined}
                helperText={
                  price !== undefined ? 'Price × units held' : units ? 'Whole holding' : undefined
                }
                // Blank stays blank: it removes the year, where 0 is a value.
                onValueChange={value =>
                  props.onChange(year, value === undefined ? '' : String(value))
                }
                fullWidth
              />
            </Stack>
          );
        })}
        {props.error && <Text color="error">{props.error}</Text>}
      </Stack>
    </FormDialog>
  );
}
