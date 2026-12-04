import { Delete, Edit } from '@mui/icons-material';
import { Chip, IconButton, TableCell, TableRow, Tooltip, Typography } from '@mui/material';
import { Payment } from '../../../domain/entities/loans/Payment';
import { Currency } from '../../../domain/entities/shared/Currency';
import { UIUtils } from '../../utils/UIUtils';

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
        <Tooltip title="Edit">
          <IconButton size="small" onClick={onEdit} aria-label="Edit payment">
            <Edit fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Delete">
          <IconButton size="small" onClick={onDelete} aria-label="Delete payment">
            <Delete fontSize="small" />
          </IconButton>
        </Tooltip>
      </TableCell>
    </TableRow>
  );
}
