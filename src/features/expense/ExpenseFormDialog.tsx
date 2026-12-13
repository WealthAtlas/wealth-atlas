import { FormDialog } from '@/ui/FormDialog';
import { AmountField } from '@/ui/AmountField';
import { UIUtils } from '@/ui/UIUtils';
import { validateExpense } from './Expense';
import { isValid, issueFor } from '@/shared/ValidationIssue';
import { ExpenseCategory } from './ExpenseCategory';
import { Currency } from '@/shared/Currency';
import {
  Category as CategoryIcon,
  AttachMoney as MoneyIcon,
  Notes as NotesIcon,
} from '@mui/icons-material';
import { Box, Chip, Divider, InputAdornment, Stack, Switch, Typography } from '@mui/material';
import { ChangeEvent } from 'react';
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

  const handleSwitchChange = (field: keyof IExpense) => (event: ChangeEvent<HTMLInputElement>) => {
    onFormDataChange({
      ...formData,
      [field]: event.target.checked,
    });
  };

  const getEssentialColor = (isEssential: boolean) => (isEssential ? 'success' : 'default');

  const getEssentialText = (isEssential: boolean) => (isEssential ? 'Essential' : 'Non-Essential');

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
      <Stack spacing={3} sx={{ pt: 2 }}>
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
          {formData.amount > 0 && (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ ml: 1, mt: 0.5, display: 'block' }}
            >
              Formatted:{' '}
              {UIUtils.formatCurrency(formData.amount, formData.currency || Currency.USD)}
            </Typography>
          )}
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
        <Box
          sx={{
            p: 2,
            bgcolor: 'action.hover',
            borderRadius: 1,
            border: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Stack direction="row" alignItems="center" justifyContent="space-between">
            <Box>
              <Typography variant="subtitle2" gutterBottom>
                Expense Priority
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {formData.isEssential
                  ? 'This is a necessary expense (rent, utilities, groceries)'
                  : 'This is a discretionary expense (entertainment, dining out)'}
              </Typography>
            </Box>
            <Stack alignItems="center" spacing={1}>
              <Switch
                checked={formData.isEssential}
                onChange={handleSwitchChange('isEssential')}
                color="success"
              />
              <Chip
                label={getEssentialText(formData.isEssential)}
                color={getEssentialColor(formData.isEssential)}
                size="small"
                variant="outlined"
              />
            </Stack>
          </Stack>
        </Box>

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
