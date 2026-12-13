import { Text } from '@/ui/Text';
import { RowActions } from '@/ui/RowActions';
import { Box, Chip, Stack } from '@mui/material';
import { Expense } from './Expense';
import { UIUtils } from '@/ui/UIUtils';

export interface ExpenseCardViewProps {
  expense: Expense;
  onEdit: () => void;
  onDelete: () => void;
}

/** One expense as a line in its month. */
export function ExpenseCardView({ expense, onEdit, onDelete }: ExpenseCardViewProps) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 1 }}>
      <Text kind="muted" sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}>
        {UIUtils.formatDateShort(expense.date)}
      </Text>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Text fontWeight={500} noWrap>
          {expense.description || expense.category}
        </Text>
        <Stack direction="row" spacing={1} sx={{ mt: 0.5 }}>
          <Chip size="small" variant="outlined" label={expense.category} />
          {!expense.isEssential && (
            <Chip size="small" variant="outlined" color="warning" label="Non-essential" />
          )}
        </Stack>
      </Box>
      <Text fontWeight={600} sx={{ whiteSpace: 'nowrap' }}>
        {UIUtils.formatCurrency(expense.amount, expense.currency)}
      </Text>
      <Stack direction="row" spacing={0.5}>
        <RowActions subject="expense" onEdit={onEdit} onDelete={onDelete} />
      </Stack>
    </Box>
  );
}
