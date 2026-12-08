import { Delete, Edit } from '@mui/icons-material';
import { Box, Chip, IconButton, Stack, Tooltip, Typography } from '@mui/material';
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
      <Typography
        variant="body2"
        color="text.secondary"
        sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}
      >
        {UIUtils.formatDateShort(expense.date)}
      </Typography>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" fontWeight={500} noWrap>
          {expense.description || expense.category}
        </Typography>
        <Stack direction="row" spacing={1} sx={{ mt: 0.5 }}>
          <Chip size="small" variant="outlined" label={expense.category} />
          {!expense.isEssential && (
            <Chip size="small" variant="outlined" color="warning" label="Non-essential" />
          )}
        </Stack>
      </Box>
      <Typography variant="body2" fontWeight={600} sx={{ whiteSpace: 'nowrap' }}>
        {UIUtils.formatCurrency(expense.amount, expense.currency)}
      </Typography>
      <Stack direction="row" spacing={0.5}>
        <Tooltip title="Edit">
          <IconButton size="small" onClick={onEdit} aria-label="Edit expense">
            <Edit fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Delete">
          <IconButton size="small" onClick={onDelete} aria-label="Delete expense">
            <Delete fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>
    </Box>
  );
}
