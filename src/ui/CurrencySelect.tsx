import { Currency, getCurrencySymbol } from '@/shared/Currency';
import { SelectField, SelectFieldProps } from './SelectField';

export type CurrencySelectProps = Omit<SelectFieldProps<Currency>, 'options' | 'emptyLabel'> & {
  currencies: Currency[];
};

export function CurrencySelect({ currencies, label = 'Currency', ...props }: CurrencySelectProps) {
  return (
    <SelectField
      {...props}
      label={label}
      options={currencies.map(code => ({
        value: code,
        label: `${getCurrencySymbol(code)} ${code}`,
      }))}
    />
  );
}
