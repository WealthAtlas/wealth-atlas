import { MenuItem } from '@mui/material';
import { ReactNode } from 'react';
import { TextInput, TextInputProps } from './TextInput';

export interface SelectOption<T> {
  value: T;
  label: ReactNode;
}

export type SelectFieldProps<T> = Omit<
  TextInputProps,
  'value' | 'onChange' | 'select' | 'children'
> & {
  value: T | '';
  options: SelectOption<T>[];
  /** A first choice that means "none"; choosing it gives `''`. */
  emptyLabel?: string;
  onValueChange: (value: T) => void;
};

/** The one dropdown. A stored value that is no longer offered still shows, never a blank. */
export function SelectField<T extends string | number>({
  value,
  options,
  emptyLabel,
  onValueChange,
  ...props
}: SelectFieldProps<T>) {
  const unlisted = value !== '' && !options.some(option => option.value === value);

  return (
    <TextInput {...props} select value={value} onChange={e => onValueChange(e.target.value as T)}>
      {emptyLabel !== undefined && (
        <MenuItem value="">
          <em>{emptyLabel}</em>
        </MenuItem>
      )}
      {unlisted && <MenuItem value={value}>{value}</MenuItem>}
      {options.map(option => (
        <MenuItem key={option.value} value={option.value}>
          {option.label}
        </MenuItem>
      ))}
    </TextInput>
  );
}
