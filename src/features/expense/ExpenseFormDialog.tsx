import { FormDialog } from '@/ui/FormDialog';
import { AmountField } from '@/ui/AmountField';
import { validateExpense } from './Expense';
import { isValid, issueFor } from '@/shared/ValidationIssue';
import { ExpenseCategory } from './ExpenseCategory';
import { Currency } from '@/shared/Currency';
import {
  Category as CategoryIcon,
  AttachMoney as MoneyIcon,
  Notes as NotesIcon,
} from '@mui/icons-material';
import { Box, Divider, FormControlLabel, InputAdornment, Stack, Switch } from '@mui/material';
import { IExpense } from './Expense';
import { DateField } from '@/ui/DateField';
import { TextInput } from '@/ui/TextInput';
import { SelectField } from '@/ui/SelectField';
import { CurrencySelect } from '@/ui/CurrencySelect';

interface ExpenseFormDialogProps {
  open: boolean;
  title: string;
  formData: IExpense;
  /** Codes the user has configured; the picker offers these. */
  currencies: Currency[];
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: () => void;
  onFormDataChange: (data: IExpense) => void;
}

export function ExpenseFormDialog({
  open,
  title,
  currencies,
  formData,
  isSubmitting,
  onClose,
  onSubmit,
  onFormDataChange,
}: ExpenseFormDialogProps) {
  const issues = validateExpense(formData);

  return (
    <FormDialog
      open={open}
      title={title}
      icon={<MoneyIcon color="primary" />}
      maxWidth="sm"
      canSubmit={isValid(issues)}
      issues={issues}
      submitLabel="Save Expense"
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <Stack spacing={3}>
        {/* Amount Input */}
        <Box>
          <AmountField
            label="Amount"
            value={formData.amount}
            currency={formData.currency}
            onValueChange={amount => onFormDataChange({ ...formData, amount })}
            errorText={issueFor(issues, 'amount')}
            placeholder="0.00"
            autoFocus
          />
        </Box>

        {/* Currency and Date Row */}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <CurrencySelect
            required
            value={formData.currency || ''}
            currencies={currencies}
            errorText={issueFor(issues, 'currency')}
            onValueChange={currency => onFormDataChange({ ...formData, currency })}
          />

          <DateField
            name="expenseDate"
            label="Date"
            value={formData.date}
            errorText={issueFor(issues, 'date')}
            onValueChange={date => date && onFormDataChange({ ...formData, date })}
            required
            fullWidth
          />
        </Stack>

        <Divider />

        {/* Category Selection */}
        <SelectField
          label="Category"
          value={formData.category || ''}
          errorText={issueFor(issues, 'category')}
          onValueChange={category => onFormDataChange({ ...formData, category })}
          options={Object.values(ExpenseCategory).map(category => ({
            value: category,
            label: category,
          }))}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <CategoryIcon color="action" />
                </InputAdornment>
              ),
            },
          }}
        />

        {/* Essential Toggle */}
        <FormControlLabel
          control={
            <Switch
              checked={formData.isEssential}
              onChange={event =>
                onFormDataChange({ ...formData, isEssential: event.target.checked })
              }
              color="success"
            />
          }
          label="Essential expense"
        />

        {/* Description */}
        <TextInput
          label="Description"
          value={formData.description || ''}
          onChange={e => onFormDataChange({ ...formData, description: e.target.value })}
          multiline
          rows={3}
          placeholder="Add notes about this expense (optional)..."
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start" sx={{ alignSelf: 'flex-start', mt: 1 }}>
                  <NotesIcon color="action" />
                </InputAdornment>
              ),
            },
          }}
        />
      </Stack>
    </FormDialog>
  );
}
