import { InputAdornment } from '@mui/material';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { formatNumberText, formatTypedText, parseNumberText, syncNumberText } from './AmountText';
import { TextInput, TextInputProps } from './TextInput';

export type NumberFieldProps = Omit<
  TextInputProps,
  'value' | 'onChange' | 'onBlur' | 'type' | 'prefix'
> & {
  value: number | undefined;
  /** How many decimals may be typed: units 6, prices 4, money and rates 2, counts 0. */
  decimals: number;
  /** Digit grouping: `en-IN` for lakhs. */
  locale?: 'en-US' | 'en-IN';
  prefix?: ReactNode;
  suffix?: ReactNode;
  onValueChange: (value: number | undefined) => void;
};

/**
 * The one number input. Text, not `type="number"`: a number input changes its
 * value on a scroll-wheel turn and accepts "e" and "-", and a finance form must
 * not change a figure without the user seeing it. Digits group as they are
 * typed; the decimals are left as typed until blur, so "1." can become "1.5".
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

  // Typed text is kept while it reads as the value; a form may store a cleared field as 0. A value
  // that arrives any other way is shown as it is, so a saved 0 is not left blank.
  const typing = useRef(false);

  useEffect(() => {
    setText(current =>
      typing.current
        ? syncNumberText(current, value, decimals, locale)
        : formatNumberText(value, decimals, locale)
    );
  }, [value, decimals, locale]);

  return (
    <TextInput
      {...props}
      type="text"
      value={text}
      onChange={e => {
        const input = e.target as HTMLInputElement;
        const parsed = parseNumberText(input.value, decimals);
        if (!parsed.ok) return;
        const typed = formatTypedText(
          input.value,
          input.selectionStart ?? input.value.length,
          locale
        );
        // Written to the input first, so React finds it in step and leaves the cursor alone.
        input.value = typed.text;
        input.setSelectionRange(typed.caret, typed.caret);
        setText(typed.text);
        typing.current = true;
        onValueChange(parsed.value);
      }}
      onBlur={() => {
        typing.current = false;
        setText(formatNumberText(value, decimals, locale));
      }}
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
        },
      }}
    />
  );
}
