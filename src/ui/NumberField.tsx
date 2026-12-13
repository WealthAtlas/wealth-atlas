import { InputAdornment, TextField, TextFieldProps } from '@mui/material';
import { ReactNode, useEffect, useState } from 'react';
import { formatNumberText, parseNumberText, syncNumberText } from './AmountText';

export type NumberFieldProps = Omit<
  TextFieldProps,
  'value' | 'onChange' | 'onBlur' | 'type' | 'prefix'
> & {
  value: number | undefined;
  /** How many decimals may be typed: units 6, prices 4, money and rates 2, counts 0. */
  decimals: number;
  /** Digit grouping once the field is left: `en-IN` for lakhs. */
  locale?: 'en-US' | 'en-IN';
  prefix?: ReactNode;
  suffix?: ReactNode;
  onValueChange: (value: number | undefined) => void;
};

/**
 * The one number input. Text, not `type="number"`: a number input changes its
 * value on a scroll-wheel turn and accepts "e" and "-", and a finance form must
 * not change a figure without the user seeing it. The text is kept as typed
 * until blur, so "1." can become "1.5".
 */
export function NumberField({
  value,
  decimals,
  locale,
  prefix,
  suffix,
  onValueChange,
  slotProps,
  ...props
}: NumberFieldProps) {
  const [text, setText] = useState(() => formatNumberText(value, decimals, locale));

  useEffect(() => {
    setText(current => syncNumberText(current, value, decimals, locale));
  }, [value, decimals, locale]);

  return (
    <TextField
      fullWidth
      {...props}
      type="text"
      value={text}
      onChange={e => {
        const parsed = parseNumberText(e.target.value, decimals);
        if (!parsed.ok) return;
        setText(e.target.value);
        onValueChange(parsed.value);
      }}
      onBlur={() => setText(formatNumberText(value, decimals, locale))}
      slotProps={{
        ...slotProps,
        input: {
          startAdornment: prefix ? (
            <InputAdornment position="start">{prefix}</InputAdornment>
          ) : undefined,
          endAdornment: suffix ? (
            <InputAdornment position="end">{suffix}</InputAdornment>
          ) : undefined,
        },
        htmlInput: {
          inputMode: decimals > 0 ? 'decimal' : 'numeric',
          style: { fontSize: '1.1rem', fontWeight: '500', textAlign: 'right' },
        },
      }}
    />
  );
}
