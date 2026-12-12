import { TextField, TextFieldProps } from '@mui/material';
import { parseUtcDay } from '@/shared/DateUtils';
import { UIUtils } from './UIUtils';

export type DateFieldProps = Omit<TextFieldProps, 'value' | 'onChange' | 'type'> & {
  value: Date | undefined;
  /**
   * A cleared optional field gives `undefined`, never an Invalid Date. A cleared
   * `required` field is ignored and keeps its last day.
   */
  onValueChange: (day: Date | undefined) => void;
};

/**
 * The one date input. It owns the round trip between the picker's `YYYY-MM-DD`
 * and a UTC calendar day (`src/shared/CLAUDE.md`), so no form converts by hand.
 */
export function DateField({ value, onValueChange, slotProps, ...props }: DateFieldProps) {
  return (
    <TextField
      {...props}
      type="date"
      value={UIUtils.formatDateForInput(value)}
      onChange={e => {
        const day = parseUtcDay(e.target.value);
        if (day || !props.required) onValueChange(day);
      }}
      slotProps={{ ...slotProps, inputLabel: { shrink: true } }}
    />
  );
}
