import { inputLocale } from '@/ui/AmountText';
import { Text } from '@/ui/Text';
import { getCurrencySymbol } from '@/shared/Currency';
import { NumberField } from '@/ui/NumberField';
import { FormDialog } from '@/ui/FormDialog';
import { AmountField } from '@/ui/AmountField';
import { validateInvestment } from './EntityValidators';
import { isValid, issueFor } from '@/shared/ValidationIssue';
import { DateField } from '@/ui/DateField';
import { formatMoney } from '@/shared/MoneyFormat';
import { IAsset } from './Asset';
import { IInvestment, InvestmentType } from './Investment';
import {
  TrendingUp as BuyIcon,
  CardGiftcard as ReceivedIcon,
  Payments as DividendIcon,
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
  Radio,
  RadioGroup,
  Stack,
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
  const isDividend = type === InvestmentType.DIVIDEND;
  const color = isSell ? 'error' : isReceived || isDividend ? 'info' : 'success';
  const TypeIcon = isSell
    ? SellIcon
    : isReceived
      ? ReceivedIcon
      : isDividend
        ? DividendIcon
        : BuyIcon;

  const issues = validateInvestment(investment);
  const units = investment.quantity ?? 0;
  const fromPrice = priceEntry.unitPrice > 0;
  // Before any units are typed an empty amount is just an unfilled form, not an error.
  const amountIssue =
    units > 0 || (isDividend && investment.totalAmount !== 0)
      ? issueFor(issues, 'totalAmount')
      : undefined;

  return (
    <FormDialog
      open={open}
      title={title}
      icon={<InvestmentIcon color="primary" />}
      tag={asset.name}
      canSubmit={isValid(issues)}
      issues={issues}
      submitLabel={
        isDividend
          ? 'Record dividend'
          : `${isSell ? 'Sell' : isReceived ? 'Record received' : 'Buy'} ${asset.name}`
      }
      // Uncoloured, so it takes the button text colour and not its background.
      submitIcon={<TypeIcon />}
      submitColor={color}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <Stack spacing={3}>
        {/* Transaction Type */}
        <Card variant="outlined">
          <CardContent sx={{ pb: 2 }}>
            <FormControl component="fieldset" fullWidth>
              <FormLabel component="legend" sx={{ mb: 2, fontWeight: 'bold' }}>
                <Stack direction="row" alignItems="center" spacing={1}>
                  <TypeIcon sx={{ color: `${color}.main` }} />
                  <Text kind="subtitle">Transaction Type</Text>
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
                      <Text>Buy / Invest</Text>
                    </Stack>
                  }
                />
                <FormControlLabel
                  value={InvestmentType.SELL}
                  control={<Radio color="error" />}
                  label={
                    <Stack direction="row" alignItems="center" spacing={1}>
                      <SellIcon sx={{ color: 'error.main', fontSize: 20 }} />
                      <Text>Sell / Redeem</Text>
                    </Stack>
                  }
                />
                <FormControlLabel
                  value={InvestmentType.RECEIVED}
                  control={<Radio color="info" />}
                  label={
                    <Stack direction="row" alignItems="center" spacing={1}>
                      <ReceivedIcon sx={{ color: 'info.main', fontSize: 20 }} />
                      <Text>Received (gift / inheritance)</Text>
                    </Stack>
                  }
                />
                <FormControlLabel
                  value={InvestmentType.DIVIDEND}
                  control={<Radio color="info" />}
                  label={
                    <Stack direction="row" alignItems="center" spacing={1}>
                      <DividendIcon sx={{ color: 'info.main', fontSize: 20 }} />
                      <Text>Dividend</Text>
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
          <DateField
            label="Transaction Date"
            value={investment.date}
            onValueChange={date => date && onTransactionChange({ ...investment, date })}
            errorText={issueFor(issues, 'date')}
            required
            fullWidth
          />

          {!isDividend && (
            <NumberField
              label="Quantity / Units"
              decimals={6}
              value={investment.quantity}
              onValueChange={quantity =>
                onTransactionChange({ ...investment, quantity: quantity || undefined })
              }
              prefix={<QuantityIcon color="action" />}
              errorText={issueFor(issues, 'quantity')}
              helperText={
                units > 0 && investment.totalAmount > 0 && !fromPrice
                  ? `${formatMoney(investment.totalAmount / units, asset.currency)} per unit`
                  : 'Optional for a lump sum'
              }
              fullWidth
            />
          )}
        </Stack>

        {/* Optional: let the total be worked out from a price per unit */}
        {!isDividend && (
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <NumberField
              label="Price per unit (optional)"
              decimals={4}
              value={priceEntry.unitPrice || undefined}
              onValueChange={unitPrice =>
                onPriceEntryChange({ ...priceEntry, unitPrice: unitPrice ?? 0 })
              }
              prefix={getCurrencySymbol(asset.currency)}
              locale={inputLocale(asset.currency)}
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
        )}

        <AmountField
          label={isDividend ? 'Dividend amount' : 'Total Amount'}
          value={investment.totalAmount}
          currency={asset.currency}
          disabled={fromPrice}
          onValueChange={totalAmount => onTransactionChange({ ...investment, totalAmount })}
          errorText={amountIssue}
          helperText={
            fromPrice
              ? `Price × units ${isSell ? '−' : '+'} fees`
              : isDividend
                ? 'The declared amount, before tax'
                : isReceived
                  ? 'Its value on the day you received it — not counted as invested'
                  : isSell
                    ? 'What the sale brought in, after fees'
                    : 'Total paid, including fees. 0 with units for a split or bonus'
          }
        />
      </Stack>
    </FormDialog>
  );
}
