import { Typography, TypographyProps } from '@mui/material';
import { formatReturn } from '@/shared/NumberFormat';
import { gainColor } from './gainColor';

/** A return ("+12.34%"), signed and coloured; `suffix` adds words such as " a year". */
export function ReturnText({
  value,
  suffix,
  ...props
}: TypographyProps & { value: number | undefined; suffix?: string }) {
  return (
    <Typography variant="body2" color={gainColor(value)} {...props}>
      {formatReturn(value)}
      {suffix}
    </Typography>
  );
}
