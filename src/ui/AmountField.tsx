import { Typography } from '@mui/material';
import { Currency, getCurrencySymbol } from '@/shared/Currency';
import { NumberField, NumberFieldProps } from './NumberField';
import { inputLocale } from './AmountText';

export type AmountFieldProps = Omit<
  NumberFieldProps,
  'value' | 'onValueChange' | 'decimals' | 'prefix' | 'locale'
> & {
  value: number;
  currency?: Currency | undefined;
  onValueChange: (value: number) => void;
};

/** A money input: digits with up to two decimals; blank reads as 0. */
export function AmountField({ value, currency, onValueChange, ...props }: AmountFieldProps) {
  return (
    <NumberField
      required
      {...props}
      decimals={2}
      locale={inputLocale(currency)}
      value={value > 0 ? value : undefined}
      onValueChange={next => onValueChange(next ?? 0)}
      prefix={
        currency && (
          <Typography variant="body1" color="primary" fontWeight="bold">
            {getCurrencySymbol(currency)}
          </Typography>
        )
      }
    />
  );
}
