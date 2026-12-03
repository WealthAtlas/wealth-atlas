import { Currency } from '@/domain/entities/shared/Currency';
import { ExpandMore } from '@mui/icons-material';
import {
  alpha,
  Box,
  Card,
  CardActionArea,
  CardContent,
  Divider,
  LinearProgress,
  Stack,
  Typography,
} from '@mui/material';
import { useState } from 'react';
import { MonthlyExpense } from '../../../domain/entities/expenses/MonthlyExpense';
import { ExpenseCardContainer } from '../../containers/expense/ExpenseCardContainer';
import { UIUtils } from '../../utils/UIUtils';

/** A month's spend in one currency. Nothing converts, so these never merge. */
export interface MonthlyCurrencyTotals {
  currency: Currency;
  total: number;
  essential: number;
  nonEssential: number;
}

export interface MonthlyExpenseViewProps {
  monthlyExpense: MonthlyExpense;
  /**
   * One entry per currency spent this month, largest first. An expense is left
   * in the currency it was paid in, so a month spent in two currencies gets two
   * totals side by side rather than one blended figure — a rate would restate
   * what was actually spent.
   */
  currencyTotals: MonthlyCurrencyTotals[];
  deleteExpense: (id: number) => void;
  refresh: () => void;
}

function essentialShare(totals: MonthlyCurrencyTotals): number {
  return totals.total > 0 ? Math.round((totals.essential / totals.total) * 100) : 0;
}

/**
 * The essential/non-essential split for one currency. Rendered once per currency
 * present, with the code shown only when there is more than one — a single
 * currency month should read exactly as it always did.
 */
function CurrencyBreakdown({
  totals,
  showCurrency,
}: {
  totals: MonthlyCurrencyTotals;
  showCurrency: boolean;
}) {
  const percentage = essentialShare(totals);

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: 1 }}>
        <Typography variant="body2" color="text.secondary">
          {showCurrency ? `Essential share (${totals.currency})` : 'Essential share'}
        </Typography>
        <Typography variant="body2" fontWeight={600}>
          {percentage}%
        </Typography>
      </Box>
      <LinearProgress
        variant="determinate"
        value={percentage}
        aria-label={`${percentage}% of spending was essential`}
        sx={{
          height: 8,
          borderRadius: 4,
          bgcolor: theme => alpha(theme.palette.warning.main, 0.25),
          '& .MuiLinearProgress-bar': { bgcolor: 'success.main', borderRadius: 4 },
        }}
      />
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 1 }}>
        <Typography variant="body2">
          <Box component="span" sx={{ color: 'success.main', fontWeight: 600 }}>
            {UIUtils.formatCurrency(totals.essential, totals.currency)}
          </Box>{' '}
          essential
        </Typography>
        <Typography variant="body2">
          <Box component="span" sx={{ color: 'warning.main', fontWeight: 600 }}>
            {UIUtils.formatCurrency(totals.nonEssential, totals.currency)}
          </Box>{' '}
          non-essential
        </Typography>
      </Box>
    </Box>
  );
}

export function MonthlyExpenseView({
  monthlyExpense,
  currencyTotals,
  deleteExpense,
  refresh,
}: MonthlyExpenseViewProps) {
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const isMultiCurrency = currencyTotals.length > 1;
  const month = UIUtils.formatMonth(monthlyExpense.month);

  return (
    <Card sx={{ mb: 2 }}>
      <CardActionArea
        onClick={() => setIsExpanded(expanded => !expanded)}
        aria-expanded={isExpanded}
        aria-label={`${month}: ${isExpanded ? 'hide' : 'show'} expenses`}
      >
        <CardContent sx={{ p: { xs: 2, md: 3 } }}>
          <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="h6" component="h3">
                {month}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {monthlyExpense.expenses.length} expenses
              </Typography>
            </Box>
            {/* One figure per currency: there is no rate-free way to blend them. */}
            <Stack
              direction="row"
              spacing={1}
              sx={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}
            >
              {currencyTotals.map(totals => (
                <Typography key={totals.currency} variant="h6" component="p">
                  {UIUtils.formatCurrency(totals.total, totals.currency)}
                </Typography>
              ))}
            </Stack>
            <ExpandMore
              sx={{
                color: 'text.secondary',
                mt: 0.5,
                transform: isExpanded ? 'rotate(180deg)' : 'none',
                transition: theme => theme.transitions.create('transform'),
              }}
            />
          </Box>

          <Stack spacing={2} sx={{ mt: 2.5 }}>
            {currencyTotals.map(totals => (
              <CurrencyBreakdown
                key={totals.currency}
                totals={totals}
                showCurrency={isMultiCurrency}
              />
            ))}
          </Stack>
        </CardContent>
      </CardActionArea>

      {isExpanded && (
        <>
          <Divider />
          <Stack divider={<Divider flexItem />} sx={{ px: { xs: 2, md: 3 }, py: 1 }}>
            {monthlyExpense.getSortedExpenses().map(expense => (
              <Box key={expense.id} sx={{ py: 1 }}>
                <ExpenseCardContainer
                  expenseId={expense.id!}
                  deleteExpense={deleteExpense}
                  refresh={refresh}
                />
              </Box>
            ))}
          </Stack>
        </>
      )}
    </Card>
  );
}
