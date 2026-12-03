import { Currency } from '@/domain/entities/shared/Currency';
import { Alert, Button } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';

export interface UnratedCurrencyAlertProps {
  currencies: Currency[];
  /** What counted as zero, as a plural noun phrase: "Assets", "Holdings and loans". */
  subject: string;
}

/**
 * A currency with no rate converts to 0, never 1:1 (entities CLAUDE.md), so every
 * total built over it is short. Saying so matters most for loans: a zeroed loan
 * inflates net worth, which reads as good news rather than missing configuration.
 */
export function UnratedCurrencyAlert({ currencies, subject }: UnratedCurrencyAlertProps) {
  if (currencies.length === 0) return null;
  const these = currencies.length > 1 ? 'those currencies' : 'that currency';
  return (
    <Alert
      severity="warning"
      sx={{ mb: 3 }}
      action={
        <Button color="inherit" size="small" component={RouterLink} to="/settings">
          Add a rate
        </Button>
      }
    >
      No exchange rate for {currencies.join(', ')}. {subject} in {these} count as zero in these
      totals.
    </Alert>
  );
}
