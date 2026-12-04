import { ExpandMore } from '@mui/icons-material';
import {
  Box,
  Card,
  CardActionArea,
  CardContent,
  Collapse,
  Divider,
  Stack,
  Typography,
} from '@mui/material';
import { useState } from 'react';
import { Expense } from '../../../domain/entities/expenses/Expense';
import { MonthlyExpense } from '../../../domain/entities/expenses/MonthlyExpense';
import { UIUtils } from '../../utils/UIUtils';
import { ExpenseCardView } from './ExpenseCardView';

export interface MonthlyExpenseViewProps {
  monthlyExpense: MonthlyExpense;
  defaultExpanded: boolean;
  onEdit: (expense: Expense) => void;
  onDelete: (id: number) => void;
}

/**
 * A month's spending: one total per currency it was paid in, side by side
 * rather than blended — a rate would restate what was actually spent — and the
 * expenses themselves on demand.
 */
export function MonthlyExpenseView({
  monthlyExpense,
  defaultExpanded,
  onEdit,
  onDelete,
}: MonthlyExpenseViewProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const month = UIUtils.formatMonth(monthlyExpense.month);
  const count = monthlyExpense.expenses.length;

  return (
    <Card sx={{ mb: 2 }}>
      <CardActionArea
        onClick={() => setIsExpanded(expanded => !expanded)}
        aria-expanded={isExpanded}
        aria-label={`${month}: ${isExpanded ? 'hide' : 'show'} expenses`}
      >
        <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="subtitle1" component="h3" fontWeight={600}>
              {month}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {count} {count === 1 ? 'expense' : 'expenses'}
            </Typography>
          </Box>
          <Stack spacing={0.25} sx={{ textAlign: 'right' }}>
            {monthlyExpense.getCurrencies().map(currency => (
              <Typography key={currency} variant="subtitle1" fontWeight={600}>
                {UIUtils.formatCurrency(monthlyExpense.getTotalAmount(currency), currency)}
              </Typography>
            ))}
          </Stack>
          <ExpandMore
            sx={{
              color: 'text.secondary',
              transform: isExpanded ? 'rotate(180deg)' : 'none',
              transition: theme => theme.transitions.create('transform'),
            }}
          />
        </CardContent>
      </CardActionArea>

      <Collapse in={isExpanded} unmountOnExit>
        <Divider />
        <Stack divider={<Divider flexItem />} sx={{ px: 2, py: 0.5 }}>
          {monthlyExpense.getSortedExpenses().map(expense => (
            <ExpenseCardView
              key={expense.id}
              expense={expense}
              onEdit={() => onEdit(expense)}
              onDelete={() => onDelete(expense.id!)}
            />
          ))}
        </Stack>
      </Collapse>
    </Card>
  );
}
