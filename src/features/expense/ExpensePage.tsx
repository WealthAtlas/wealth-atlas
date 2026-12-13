import { formatShare } from '@/shared/NumberFormat';
import { EmptyState } from '@/ui/EmptyState';
import { PageShell } from '@/ui/PageShell';
import { StatRow } from '@/ui/StatRow';
import { Search } from '@mui/icons-material';
import {
  Box,
  Card,
  CardContent,
  Chip,
  InputAdornment,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material';
import { TextInput } from '@/ui/TextInput';
import { Expense } from './Expense';
import { MonthlyExpense } from './MonthlyExpense';
import { Currency } from '@/shared/Currency';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { UnratedCurrencyAlert } from '@/ui/UnratedCurrencyAlert';
import { UIUtils } from '@/ui/UIUtils';
import { ExpenseChartsView } from './ExpenseChartsView';
import { MonthlyExpenseView } from './MonthlyExpenseView';

/** Recent spending in the primary currency, each expense at its year's rate. */
export interface ExpenseSummary {
  currency: Currency;
  thisMonth: number;
  lastTwelveMonths: number;
  averageMonth: number;
  essentialPercent: number;
}

export interface ExpensesPageProps {
  isLoading: boolean;
  /** Whether any expense exists, before the search and category filter. */
  hasExpenses: boolean;
  /** The filtered expenses, by month, most recent first. */
  monthlyExpenses: MonthlyExpense[];
  converter: CurrencyConverter;
  /** Currencies of any expense on record with no rate: they count as zero everywhere. */
  unratedCurrencies: Currency[];
  /** Undefined when nothing was spent in the last twelve months. */
  summary: ExpenseSummary | undefined;
  categories: string[];
  /** Empty for every category. */
  category: string;
  search: string;
  onCategoryChange: (category: string) => void;
  onSearchChange: (search: string) => void;
  onAdd: () => void;
  onEdit: (expense: Expense) => void;
  onDelete: (id: number) => void;
}

export function ExpensesPage(props: ExpensesPageProps) {
  const { summary } = props;

  return (
    <PageShell title="Expenses" primaryAction={{ label: 'Add expense', onClick: props.onAdd }}>
      <UnratedCurrencyAlert currencies={props.unratedCurrencies} subject="Expenses" />
      {summary && (
        <>
          <StatRow
            stats={[
              {
                label: 'This month',
                value: UIUtils.formatCurrency(summary.thisMonth, summary.currency),
              },
              {
                label: 'Last 12 months',
                value: UIUtils.formatCurrency(summary.lastTwelveMonths, summary.currency),
              },
              {
                label: 'Average month',
                value: UIUtils.formatCurrency(summary.averageMonth, summary.currency),
              },
              { label: 'Essential', value: formatShare(summary.essentialPercent) },
            ]}
          />
        </>
      )}

      {props.isLoading ? (
        <Skeleton variant="rounded" height={360} sx={{ borderRadius: 3 }} />
      ) : !props.hasExpenses ? (
        <EmptyState title="No expenses yet" actionLabel="Add expense" onAction={props.onAdd}>
          Record what you spend to see monthly totals, the essential share and where it goes.
        </EmptyState>
      ) : (
        <>
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            spacing={2}
            alignItems={{ md: 'center' }}
            sx={{ mb: 3 }}
          >
            <TextInput
              placeholder="Search expenses"
              value={props.search}
              onChange={event => props.onSearchChange(event.target.value)}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <Search fontSize="small" />
                    </InputAdornment>
                  ),
                },
                htmlInput: { 'aria-label': 'Search expenses' },
              }}
              fullWidth={false}
              sx={{ minWidth: { md: 280 } }}
            />
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              {['', ...props.categories].map(category => (
                <Chip
                  key={category || 'all'}
                  label={category || 'All'}
                  color={props.category === category ? 'primary' : 'default'}
                  variant={props.category === category ? 'filled' : 'outlined'}
                  onClick={() => props.onCategoryChange(category)}
                />
              ))}
            </Box>
          </Stack>

          {props.monthlyExpenses.length === 0 ? (
            <EmptyState title="No matching expenses">
              Nothing matches that search in this category.
            </EmptyState>
          ) : (
            <>
              <Card sx={{ mb: 3 }}>
                <CardContent>
                  <ExpenseChartsView
                    monthlyExpenses={props.monthlyExpenses}
                    converter={props.converter}
                  />
                </CardContent>
              </Card>

              <Typography variant="h6" component="h2" sx={{ mb: 2 }}>
                By month
              </Typography>
              {props.monthlyExpenses.map((monthlyExpense, index) => (
                <MonthlyExpenseView
                  key={monthlyExpense.month.toISOString()}
                  monthlyExpense={monthlyExpense}
                  converter={props.converter}
                  defaultExpanded={index === 0}
                  onEdit={props.onEdit}
                  onDelete={props.onDelete}
                />
              ))}
            </>
          )}
        </>
      )}
    </PageShell>
  );
}
