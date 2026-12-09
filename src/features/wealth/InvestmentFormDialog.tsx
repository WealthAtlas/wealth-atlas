import { FormDialog } from '@/ui/FormDialog';
import { AmountField } from '@/ui/AmountField';
import { formatAmountText } from '@/ui/AmountText';
import { UIUtils } from '@/ui/UIUtils';
import { validateInvestment } from './EntityValidators';
import { isValid } from '@/shared/ValidationIssue';
import { IAsset } from './Asset';
import { IInvestment, InvestmentType } from './Investment';
import { getCurrencySymbol } from '@/shared/Currency';
import {
  TrendingUp as BuyIcon,
  Calculate as CalculateIcon,
  CalendarToday as CalendarIcon,
  CardGiftcard as ReceivedIcon,
  AccountBalance as InvestmentIcon,
  Timeline as QuantityIcon,
  TrendingDown as SellIcon,
} from '@mui/icons-material';
import {
  Alert,
  Box,
  Card,
  CardContent,
  Divider,
  FormControl,
  FormControlLabel,
  FormLabel,
  InputAdornment,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useEffect, useState } from 'react';

export interface InvestmentFormDialogProps {
  open: boolean;
  title: string;
  asset: IAsset;
  investment: IInvestment;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: () => void;
  onTransactionChange: (transaction: IInvestment) => void;
}

export function InvestmentFormDialog({
  open,
  title,
  asset,
  investment,
  isSubmitting,
  onClose,
  onSubmit,
  onTransactionChange,
}: InvestmentFormDialogProps) {
  const [formattedQuantity, setFormattedQuantity] = useState<string>('');

  // Sync formatted values with investment data
  useEffect(() => {
    if (investment.quantity && investment.quantity > 0) {
      setFormattedQuantity(investment.quantity.toString());
    } else {
      setFormattedQuantity('');
    }
  }, [investment.quantity]);

  const handleQuantityChange = (value: string) => {
    // Allow numbers and decimal for quantity
    if (value === '' || /^\d*\.?\d*$/.test(value)) {
      setFormattedQuantity(value);
      const numericValue = parseFloat(value) || undefined;
      onTransactionChange({
        ...investment,
        quantity: numericValue,
      });
    }
  };

  const type = investment.type || InvestmentType.BUY;
  const isReceived = type === InvestmentType.RECEIVED;
  const color = type === InvestmentType.SELL ? 'error' : isReceived ? 'info' : 'success';
  const TypeIcon = type === InvestmentType.SELL ? SellIcon : isReceived ? ReceivedIcon : BuyIcon;

  const calculateUnitPrice = (): number => {
    if (investment.totalAmount > 0 && investment.quantity && investment.quantity > 0) {
      return investment.totalAmount / investment.quantity;
    }
    return 0;
  };

  const isFormValid = isValid(validateInvestment(investment));

  return (
    <FormDialog
      open={open}
      title={title}
      icon={<InvestmentIcon color="primary" />}
      tag={asset.name}
      canSubmit={isFormValid}
      submitLabel={`${type === InvestmentType.SELL ? 'Sell' : isReceived ? 'Record received' : 'Buy'} ${asset.name}`}
      // Uncoloured, so it takes the button text colour and not its background.
      submitIcon={<TypeIcon />}
      submitColor={color}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <Stack spacing={3} sx={{ pt: 2 }}>
        {/* Transaction Type */}
        <Card variant="outlined">
          <CardContent sx={{ pb: 2 }}>
            <FormControl component="fieldset" fullWidth>
              <FormLabel component="legend" sx={{ mb: 2, fontWeight: 'bold' }}>
                <Stack direction="row" alignItems="center" spacing={1}>
                  <TypeIcon sx={{ color: `${color}.main` }} />
                  <Typography variant="subtitle1">Transaction Type</Typography>
                </Stack>
              </FormLabel>
              <RadioGroup
                row
                value={type}
                onChange={e =>
                  onTransactionChange({
                    ...investment,
                    type: e.target.value as InvestmentType,
                  })
                }
                sx={{ gap: 3 }}
              >
                <FormControlLabel
                  value={InvestmentType.BUY}
                  control={<Radio color="success" />}
                  label={
                    <Stack direction="row" alignItems="center" spacing={1}>
                      <BuyIcon sx={{ color: 'success.main', fontSize: 20 }} />
                      <Typography>Buy / Invest</Typography>
                    </Stack>
                  }
                />
                <FormControlLabel
                  value={InvestmentType.SELL}
                  control={<Radio color="error" />}
                  label={
                    <Stack direction="row" alignItems="center" spacing={1}>
                      <SellIcon sx={{ color: 'error.main', fontSize: 20 }} />
                      <Typography>Sell / Redeem</Typography>
                    </Stack>
                  }
                />
                <FormControlLabel
                  value={InvestmentType.RECEIVED}
                  control={<Radio color="info" />}
                  label={
                    <Stack direction="row" alignItems="center" spacing={1}>
                      <ReceivedIcon sx={{ color: 'info.main', fontSize: 20 }} />
                      <Typography>Received (gift / inheritance)</Typography>
                    </Stack>
                  }
                />
              </RadioGroup>
            </FormControl>
          </CardContent>
        </Card>

        <Divider />

        {/* Date and Amount Row */}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField
            label="Transaction Date"
            value={UIUtils.formatDateForInput(investment.date ?? new Date())}
            onChange={e =>
              onTransactionChange({
                ...investment,
                date: e.target.value ? new Date(e.target.value) : new Date(),
              })
            }
            type="date"
            InputLabelProps={{ shrink: true }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <CalendarIcon color="action" />
                </InputAdornment>
              ),
            }}
            required
            fullWidth
          />

          <Box flexGrow={1}>
            <AmountField
              label="Total Amount"
              value={investment.totalAmount}
              currency={asset.currency}
              onValueChange={totalAmount => onTransactionChange({ ...investment, totalAmount })}
              helperText={
                isReceived
                  ? 'Its value on the day you received it — not counted as invested'
                  : 'Total amount invested (including fees)'
              }
            />
            {investment.totalAmount > 0 && (
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ ml: 1, mt: 0.5, display: 'block' }}
              >
                Formatted: {getCurrencySymbol(asset.currency)}{' '}
                {formatAmountText(investment.totalAmount)}
              </Typography>
            )}
          </Box>
        </Stack>

        {/* Quantity */}
        <Box>
          <TextField
            label="Quantity / Units"
            value={formattedQuantity}
            onChange={e => handleQuantityChange(e.target.value)}
            type="text"
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <QuantityIcon color="action" />
                </InputAdornment>
              ),
            }}
            inputProps={{
              inputMode: 'decimal',
              pattern: '[0-9]*\\.?[0-9]*',
              style: { textAlign: 'right' },
            }}
            helperText="Number of units/shares (optional for lump sum investments)"
            fullWidth
          />
        </Box>

        {/* Calculations Card */}
        {investment.totalAmount > 0 && (investment.quantity ?? 0) > 0 && (
          <Card variant="outlined" sx={{ bgcolor: 'action.hover' }}>
            <CardContent>
              <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
                <CalculateIcon color="primary" />
                <Typography variant="subtitle1" fontWeight="bold">
                  Investment Summary
                </Typography>
              </Stack>

              <Stack spacing={1}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">
                    Total Amount:
                  </Typography>
                  <Typography variant="body1" fontWeight="bold">
                    {getCurrencySymbol(asset.currency)} {formatAmountText(investment.totalAmount)}
                  </Typography>
                </Box>

                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">
                    Quantity:
                  </Typography>
                  <Typography variant="body1" fontWeight="bold">
                    {investment.quantity} units
                  </Typography>
                </Box>

                <Divider sx={{ my: 1 }} />

                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">
                    Price per Unit:
                  </Typography>
                  <Typography variant="body1" fontWeight="bold" color="primary.main">
                    {getCurrencySymbol(asset.currency)} {formatAmountText(calculateUnitPrice())}
                  </Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        )}

        {/* Validation Alert */}
        {!isFormValid && investment.totalAmount > 0 && (
          <Alert severity="warning" variant="outlined">
            Please ensure all required fields are filled correctly.
          </Alert>
        )}
      </Stack>
    </FormDialog>
  );
}
