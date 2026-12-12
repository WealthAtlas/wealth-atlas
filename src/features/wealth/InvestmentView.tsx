import { formatUnits } from '@/shared/NumberFormat';
import { Delete, Edit } from '@mui/icons-material';
import { Chip, IconButton, TableCell, TableRow, Tooltip, Typography } from '@mui/material';
import { Investment, InvestmentType } from './Investment';
import { Currency } from '@/shared/Currency';
import { UIUtils } from '@/ui/UIUtils';

export interface InvestmentViewProps {
  investment: Investment;
  currency: Currency;
  /** False when no transaction of the asset records units: the columns are hidden. */
  showUnits: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

/** One transaction as a table row. */
export function InvestmentView({
  investment,
  currency,
  showUnits,
  onEdit,
  onDelete,
}: InvestmentViewProps) {
  const isSell = investment.type === InvestmentType.SELL;
  const label = isSell ? 'Sell' : investment.isReceived() ? 'Received' : 'Buy';
  const hasUnits = investment.quantity !== undefined && investment.quantity > 0;

  return (
    <TableRow hover>
      <TableCell>{UIUtils.formatDate(investment.date)}</TableCell>
      <TableCell>
        <Chip
          label={label}
          size="small"
          color={isSell ? 'error' : investment.isReceived() ? 'info' : 'success'}
          variant="outlined"
        />
        {investment.sipId !== undefined && (
          <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
            SIP
          </Typography>
        )}
      </TableCell>
      {showUnits && (
        <>
          <TableCell align="right">{hasUnits ? formatUnits(investment.quantity) : '—'}</TableCell>
          <TableCell align="right">
            {hasUnits ? UIUtils.formatCurrency(investment.getUnitPrice(), currency) : '—'}
          </TableCell>
        </>
      )}
      <TableCell align="right">
        <Typography variant="body2" fontWeight={600} color={isSell ? 'error.main' : 'text.primary'}>
          {isSell ? '−' : ''}
          {UIUtils.formatCurrency(investment.totalAmount, currency)}
        </Typography>
      </TableCell>
      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
        <Tooltip title="Edit">
          <IconButton size="small" onClick={onEdit} aria-label="Edit transaction">
            <Edit fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Delete">
          <IconButton size="small" onClick={onDelete} aria-label="Delete transaction">
            <Delete fontSize="small" />
          </IconButton>
        </Tooltip>
      </TableCell>
    </TableRow>
  );
}
