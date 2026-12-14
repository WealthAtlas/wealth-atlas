import { Text } from '@/ui/Text';
import { RowActions } from '@/ui/RowActions';
import { formatUnits } from '@/shared/NumberFormat';
import { Chip, TableCell, TableRow } from '@mui/material';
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
  const isIncome = investment.isReceived() || investment.isDividend();
  const label = isSell
    ? 'Sell'
    : investment.isReceived()
      ? 'Received'
      : investment.isDividend()
        ? 'Dividend'
        : 'Buy';
  const hasUnits = investment.quantity !== undefined && investment.quantity > 0;

  return (
    <TableRow hover>
      <TableCell>{UIUtils.formatDate(investment.date)}</TableCell>
      <TableCell>
        <Chip
          label={label}
          size="small"
          color={isSell ? 'error' : isIncome ? 'info' : 'success'}
          variant="outlined"
        />
        {investment.sipId !== undefined && (
          <Text kind="hint" sx={{ ml: 1 }}>
            SIP
          </Text>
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
        <Text fontWeight={600} color={isSell ? 'error.main' : 'text.primary'}>
          {isSell ? '−' : ''}
          {UIUtils.formatCurrency(investment.totalAmount, currency)}
        </Text>
      </TableCell>
      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
        <RowActions subject="transaction" onEdit={onEdit} onDelete={onDelete} />
      </TableCell>
    </TableRow>
  );
}
