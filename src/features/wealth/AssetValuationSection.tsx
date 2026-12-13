import { Text } from '@/ui/Text';
import { getCurrencySymbol } from '@/shared/Currency';
import { NumberField } from '@/ui/NumberField';
import { inputLocale } from '@/ui/AmountText';
import { Box, useMediaQuery, useTheme } from '@mui/material';
import { AmountField } from '@/ui/AmountField';
import { SelectField } from '@/ui/SelectField';
import { issueFor } from '@/shared/ValidationIssue';
import { validateAsset } from './EntityValidators';
import { DateField } from '@/ui/DateField';
import { formatUnits } from '@/shared/NumberFormat';
import { ValueModel } from './ValueModel';
import { AssetSectionProps } from './AssetBasicsSection';

const VALUE_MODEL_OPTIONS = [
  {
    value: ValueModel.MARKET_BASED,
    label: (
      <Box>
        <Text sx={{ fontWeight: 500 }}>Market Based</Text>
        <Text kind="hint">Current market value (Stocks, Mutual Funds, REITs)</Text>
      </Box>
    ),
  },
  {
    value: ValueModel.FIXED_INCOME,
    label: (
      <Box>
        <Text sx={{ fontWeight: 500 }}>Fixed Income</Text>
        <Text kind="hint">Calculated from interest rate (Fixed Deposits, Bonds)</Text>
      </Box>
    ),
  },
  {
    value: ValueModel.MATURITY_BASED,
    label: (
      <Box>
        <Text sx={{ fontWeight: 500 }}>Maturity Based</Text>
        <Text kind="hint">Fixed maturity amount (Insurance, Endowments)</Text>
      </Box>
    ),
  },
];

export interface AssetValuationSectionProps extends AssetSectionProps {
  /** Units held today; with some, the current value can be typed as a price per unit. */
  unitsHeld: number | undefined;
  unitPrice: number | undefined;
  onUnitPriceChange: (price: number | undefined) => void;
}

/** The value model and the fields that model needs. */
export function AssetValuationSection({
  asset,
  onAssetChange,
  unitsHeld,
  unitPrice,
  onUnitPriceChange,
}: AssetValuationSectionProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const issues = validateAsset(asset);
  return (
    <Box sx={{ mb: 3 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
        <Text kind="title">Valuation Model</Text>
      </Box>

      <SelectField
        margin="normal"
        required
        label="Pricing Model"
        value={asset.valueModel}
        onValueChange={valueModel => onAssetChange({ ...asset, valueModel })}
        options={VALUE_MODEL_OPTIONS}
      />

      {/* Conditional Fields Based on Value Model */}
      {asset.valueModel === ValueModel.FIXED_INCOME && (
        <Box>
          <NumberField
            label="Annual Interest Rate (%)"
            decimals={2}
            suffix="%"
            value={asset.interestRate}
            onValueChange={interestRate =>
              onAssetChange({ ...asset, interestRate: interestRate || undefined })
            }
            fullWidth
            margin="normal"
            required
            placeholder="e.g., 7.5"
            errorText={issueFor(issues, 'interestRate')}
            helperText="The effective annual rate, in percent"
          />
          <DateField
            label="Maturity Date (Optional)"
            value={asset.maturityDate}
            onValueChange={maturityDate => onAssetChange({ ...asset, maturityDate })}
            fullWidth
            margin="normal"
            helperText="Growth stops on this day"
          />
        </Box>
      )}

      {asset.valueModel === ValueModel.MATURITY_BASED && (
        <Box>
          <Box sx={{ display: 'flex', gap: 2, flexDirection: isMobile ? 'column' : 'row' }}>
            <DateField
              label="Maturity Date"
              value={asset.maturityDate}
              onValueChange={maturityDate => onAssetChange({ ...asset, maturityDate })}
              fullWidth
              margin="normal"
              required
              errorText={issueFor(issues, 'maturityDate')}
            />
            <AmountField
              label="Maturity Amount"
              value={asset.maturityAmount ?? 0}
              currency={asset.currency}
              onValueChange={amount =>
                onAssetChange({ ...asset, maturityAmount: amount || undefined })
              }
              margin="normal"
              placeholder="Final amount at maturity"
              errorText={issueFor(issues, 'maturityAmount')}
              helperText="Amount paid at maturity"
            />
          </Box>
          <NumberField
            label="Surrender value today (Optional)"
            decimals={2}
            prefix={getCurrencySymbol(asset.currency)}
            locale={inputLocale(asset.currency)}
            value={asset.manualValue}
            onValueChange={manualValue =>
              onAssetChange({ ...asset, manualValue, manualValueUpdatedAt: new Date() })
            }
            margin="normal"
            helperText="What the insurer would pay now. Used as the value from today."
          />
        </Box>
      )}

      {asset.valueModel === ValueModel.MARKET_BASED && (
        <Box>
          {!!unitsHeld && (
            <NumberField
              label="Price per unit today (Optional)"
              decimals={4}
              prefix={getCurrencySymbol(asset.currency)}
              locale={inputLocale(asset.currency)}
              value={unitPrice}
              onValueChange={onUnitPriceChange}
              margin="normal"
              fullWidth
              helperText={`× ${formatUnits(unitsHeld)} units held fills in the value below`}
            />
          )}
          <NumberField
            label="Current value of the whole holding (Optional)"
            decimals={2}
            prefix={getCurrencySymbol(asset.currency)}
            locale={inputLocale(asset.currency)}
            value={asset.manualValue}
            // 0 is a real value (written off); only an empty box is "none".
            onValueChange={manualValue =>
              onAssetChange({ ...asset, manualValue, manualValueUpdatedAt: new Date() })
            }
            margin="normal"
            disabled={unitPrice !== undefined}
            placeholder="All units together, not the price per unit"
            helperText={
              unitPrice !== undefined ? 'Price × units held' : 'Or set up live market data below'
            }
          />
        </Box>
      )}
    </Box>
  );
}
