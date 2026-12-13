import { ReactNode } from 'react';

/** An error replaces the hint, but only once the field has been left: a new form is not all red. */
export function fieldState(left: boolean, errorText: string | undefined, hint: ReactNode) {
  const error = left && !!errorText;
  return { error, helperText: error ? errorText : hint };
}
