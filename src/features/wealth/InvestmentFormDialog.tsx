import { FormDialog } from '@/ui/FormDialog';
import { AmountField } from '@/ui/AmountField';
import { UIUtils } from '@/ui/UIUtils';
import { validateInvestment } from './EntityValidators';
import { isValid, issueFor } from '@/shared/ValidationIssue';
import { parseUtcDay } from '@/shared/DateUtils';
import { formatMoney } from '@/shared/MoneyFormat';
import { IAsset } from './Asset';
import { IInvestment, InvestmentType } from './Investment';
import {
  TrendingUp as BuyIcon,
  CalendarToday as CalendarIcon,
  CardGiftcard as ReceivedIcon,
  AccountBalance as InvestmentIcon,
  Timeline as QuantityIcon,
  TrendingDown as SellIcon,
} from '@mui/icons-material';
import {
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

/** An optional way to type the total: price per unit × units ± fees. Never stored. */
export interface PriceEntry {
  unitPrice: number;
  fees: number;
}

export interface InvestmentFormDialogProps {
  open: boolean;
  title: string;
  asset: IAsset;
  investment: IInvestment;
  priceEntry: PriceEntry;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: () => void;
  onTransactionChange: (transaction: IInvestment) => void;
  onPriceEntryChange: (entry: PriceEntry) => void;
}

export function InvestmentFormDialog({
  open,
  title,
  asset,
  investment,
  priceEntry,
  isSubmitting,
  onClose,
  onSubmit,
  onTransactionChange,
  onPriceEntryChange,
}: InvestmentFormDialogProps) {
  const type = investment.type || InvestmentType.BUY;
  const isSell = type === InvestmentType.SELL;
  const isReceived = type === InvestmentType.RECEIVED;
  const color = isSell ? 'error' : isReceived ? 'info' : 'success';
  const TypeIcon = isSell ? SellIcon : isReceived ? ReceivedIcon : BuyIcon;

  const issues = validateInvestment(investment);
  const units = investment.quantity ?? 0;
  const fromPrice = priceEntry.unitPrice > 0;
  // Before any units are typed an empty amount is just an unfilled form, not an error.
  const amountIssue = units > 0 ? issueFor(issues, 'totalAmount') : undefined;

  return (
    <FormDialog
      open={open}
      title={title}
      icon={<InvestmentIcon color="primary" />}
      tag={asset.name}
      canSubmit={isValid(issues)}
      submitLabel={`${isSell ? 'Sell' : isReceived ? 'Record received' : 'Buy'} ${asset.name}`}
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

        {/* Date and Quantity Row */}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField
            label="Transaction Date"
            value={UIUtils.formatDateForInput(investment.date)}
            onChange={e =>
              onTransactionChange({
                ...investment,
                date: parseUtcDay(e.target.value) ?? investment.date,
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
            error={!!issueFor(issues, 'date')}
            helperText={issueFor(issues, 'date')}
            required
            fullWidth
          />

          <TextField
            label="Quantity / Units"
            type="number"
            value={investment.quantity || ''}
            onChange={e =>
              onTransactionChange({
                ...investment,
                quantity: parseFloat(e.target.value) || undefined,
              })
            }
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <QuantityIcon color="action" />
                </InputAdornment>
              ),
            }}
            inputProps={{ min: 0, step: 'any' }}
            error={!!issueFor(issues, 'quantity')}
            helperText={
              issueFor(issues, 'quantity') ??
              (units > 0 && investment.totalAmount > 0 && !fromPrice
                ? `${formatMoney(investment.totalAmount / units, asset.currency)} per unit`
                : 'Optional for a lump sum')
            }
            fullWidth
          />
        </Stack>

        {/* Optional: let the total be worked out from a price per unit */}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField
            label="Price per unit (optional)"
            type="number"
            value={priceEntry.unitPrice || ''}
            onChange={e =>
              onPriceEntryChange({ ...priceEntry, unitPrice: parseFloat(e.target.value) || 0 })
            }
            inputProps={{ min: 0, step: 'any' }}
            helperText="Fills in the total from the units"
            fullWidth
          />
          {fromPrice && (
            <AmountField
              label="Fees"
              required={false}
              value={priceEntry.fees}
              currency={asset.currency}
              onValueChange={fees => onPriceEntryChange({ ...priceEntry, fees })}
              helperText={isSell ? 'Taken off what the sale brings in' : 'Added to the cost'}
            />
          )}
        </Stack>

        <AmountField
          label="Total Amount"
          value={investment.totalAmount}
          currency={asset.currency}
          disabled={fromPrice}
          onValueChange={totalAmount => onTransactionChange({ ...investment, totalAmount })}
          error={!!amountIssue}
          helperText={
            amountIssue ??
            (fromPrice
              ? `Price × units ${isSell ? '−' : '+'} fees`
              : isReceived
                ? 'Its value on the day you received it — not counted as invested'
                : isSell
                  ? 'What the sale brought in, after fees'
                  : 'Total paid, including fees. 0 with units for a split or bonus')
          }
        />
      </Stack>
    </FormDialog>
  );
}
