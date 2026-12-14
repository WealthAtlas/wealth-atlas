import { TextField, TextFieldProps } from '@mui/material';
import { useState } from 'react';
import { fieldState } from './fieldState';

export type TextInputProps = Omit<TextFieldProps, 'error'> & {
  /** The validator's message for this field, shown once the field has been left. */
  errorText?: string | undefined;
};

/** The one text input. Every other shared input is built on it. */
export function TextInput({
  errorText,
  helperText,
  onBlur,
  select,
  slotProps,
  ...props
}: TextInputProps) {
  const [left, setLeft] = useState(false);

  return (
    <TextField
      fullWidth
      {...props}
      {...fieldState(left, errorText, helperText)}
      {...(select && { select })}
      onBlur={event => {
        // Opening a list moves focus into it, which is not leaving the field.
        if (!select) setLeft(true);
        onBlur?.(event);
      }}
      slotProps={{
        ...slotProps,
        ...(select && {
          select: {
            ...(slotProps?.select as object | undefined),
            MenuProps: { disablePortal: true },
            onClose: () => setLeft(true),
          },
        }),
      }}
    />
  );
}
