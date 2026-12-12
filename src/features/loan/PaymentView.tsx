import { RowActions } from '@/ui/RowActions';
import { Chip, TableCell, TableRow, Typography } from '@mui/material';
import { Payment } from './Payment';
import { Currency } from '@/shared/Currency';
import { UIUtils } from '@/ui/UIUtils';

export interface PaymentViewProps {
  payment: Payment;
  currency: Currency;
  onEdit: () => void;
  onDelete: () => void;
}

/** One payment as a table row. Its source is a fact of the record, not a guess from its wording. */
export function PaymentView({ payment, currency, onEdit, onDelete }: PaymentViewProps) {
  return (
    <TableRow hover>
      <TableCell>{UIUtils.formatDate(payment.date)}</TableCell>
      <TableCell>
        <Typography variant="body2">{payment.description || '—'}</Typography>
      </TableCell>
      <TableCell>
        <Chip
          size="small"
          variant="outlined"
          label={payment.emiId === undefined ? 'Extra payment' : 'EMI'}
          color={payment.emiId === undefined ? 'secondary' : 'default'}
        />
      </TableCell>
      <TableCell align="right">
        <Typography variant="body2" fontWeight={600}>
          {UIUtils.formatCurrency(payment.amount, currency)}
        </Typography>
      </TableCell>
      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
        <RowActions subject="payment" onEdit={onEdit} onDelete={onDelete} />
      </TableCell>
    </TableRow>
  );
}
