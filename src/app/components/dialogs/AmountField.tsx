import { InputAdornment, TextField, TextFieldProps, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import { Currency, getCurrencySymbol } from '@/domain/entities/shared/Currency';
import { formatAmountText } from '@/app/utils/AmountText';

export type AmountFieldProps = Omit<TextFieldProps, 'value' | 'onChange' | 'onBlur' | 'type'> & {
  value: number;
  currency?: Currency | undefined;
  onValueChange: (value: number) => void;
};

/** A money input: digits with up to two decimals, kept as typed until blur. */
export function AmountField({ value, currency, onValueChange, ...props }: AmountFieldProps) {
  const [text, setText] = useState(() => formatAmountText(value));

  useEffect(() => {
    setText(formatAmountText(value));
  }, [value]);

  return (
    <TextField
      required
      fullWidth
      {...props}
      type="text"
      value={text}
      onChange={e => {
        const next = e.target.value;
        if (!/^\d*\.?\d{0,2}$/.test(next)) return;
        setText(next);
        onValueChange(parseFloat(next) || 0);
      }}
      onBlur={() => setText(formatAmountText(value))}
      InputProps={{
        startAdornment: currency ? (
          <InputAdornment position="start">
            <Typography variant="body1" color="primary" fontWeight="bold">
              {getCurrencySymbol(currency)}
            </Typography>
          </InputAdornment>
        ) : undefined,
      }}
      inputProps={{
        inputMode: 'decimal',
        pattern: '[0-9]*\\.?[0-9]*',
        style: { fontSize: '1.1rem', fontWeight: '500', textAlign: 'right' },
      }}
    />
  );
}
