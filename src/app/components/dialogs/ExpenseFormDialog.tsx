import { FormDialog } from './FormDialog';
import { AmountField } from './AmountField';
import { formatAmountText } from '@/app/utils/AmountText';
import { UIUtils } from '@/app/utils/UIUtils';
import { validateExpense } from '@/domain/validation/EntityValidators';
import { isValid } from '@/domain/validation/ValidationIssue';
import { ExpenseCategory } from '@/domain/entities/expenses/ExpenseCategory';
import { Currency, getCurrencySymbol } from '@/domain/entities/shared/Currency';
import {
  CalendarToday as CalendarIcon,
  Category as CategoryIcon,
  AttachMoney as MoneyIcon,
  Notes as NotesIcon,
} from '@mui/icons-material';
import {
  Box,
  Chip,
  Divider,
  FormControl,
  InputAdornment,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { SelectChangeEvent } from '@mui/material/Select';
import { ChangeEvent } from 'react';
import { IExpense } from '../../../domain/entities/expenses/Expense';
import { utcDay } from '@/domain/utils/DateUtils';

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
  const isFormValid = isValid(validateExpense(formData));

  const handleInputChange = (field: keyof IExpense) => (event: ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;

    if (field === 'date') {
      onFormDataChange({
        ...formData,
        [field]: utcDay(new Date(value)),
      });
    } else {
      onFormDataChange({
        ...formData,
        [field]: value,
      });
    }
  };

  const handleSelectChange = (field: keyof IExpense) => (event: SelectChangeEvent) => {
    onFormDataChange({
      ...formData,
      [field]: event.target.value,
    });
  };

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
      canSubmit={isFormValid}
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
            placeholder="0.00"
            autoFocus
          />
          {formData.amount > 0 && (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ ml: 1, mt: 0.5, display: 'block' }}
            >
              Formatted: {getCurrencySymbol(formData.currency || Currency.USD)}{' '}
              {formatAmountText(formData.amount)}
            </Typography>
          )}
        </Box>

        {/* Currency and Date Row */}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <FormControl fullWidth>
            <InputLabel>Currency</InputLabel>
            <Select
              value={formData.currency || ''}
              onChange={handleSelectChange('currency')}
              label="Currency"
              required
            >
              {currencies.map(code => (
                <MenuItem key={code} value={code}>
                  <Stack direction="row" alignItems="center" spacing={1}>
                    <Typography fontWeight="bold">{getCurrencySymbol(code)}</Typography>
                    <Typography>{code}</Typography>
                  </Stack>
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <TextField
            name="expenseDate"
            label="Date"
            type="date"
            value={UIUtils.formatDateForInput(formData.date ?? new Date())}
            onChange={handleInputChange('date')}
            required
            InputLabelProps={{ shrink: true }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <CalendarIcon color="action" />
                </InputAdornment>
              ),
            }}
            fullWidth
          />
        </Stack>

        <Divider />

        {/* Category Selection */}
        <FormControl fullWidth>
          <InputLabel>Category</InputLabel>
          <Select
            value={formData.category || ''}
            onChange={handleSelectChange('category')}
            label="Category"
            startAdornment={
              <InputAdornment position="start">
                <CategoryIcon color="action" />
              </InputAdornment>
            }
          >
            {Object.values(ExpenseCategory).map(category => (
              <MenuItem key={category} value={category}>
                {category}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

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
        <TextField
          label="Description"
          value={formData.description || ''}
          onChange={handleInputChange('description')}
          multiline
          rows={3}
          placeholder="Add notes about this expense (optional)..."
          InputProps={{
            startAdornment: (
              <InputAdornment position="start" sx={{ alignSelf: 'flex-start', mt: 1 }}>
                <NotesIcon color="action" />
              </InputAdornment>
            ),
          }}
          fullWidth
        />
      </Stack>
    </FormDialog>
  );
}
