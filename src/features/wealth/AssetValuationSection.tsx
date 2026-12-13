import { getCurrencySymbol } from '@/shared/Currency';
import { NumberField } from '@/ui/NumberField';
import { TrendingUp } from '@mui/icons-material';
import {
  alpha,
  Box,
  Card,
  CardContent,
  Theme,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { AmountField } from '@/ui/AmountField';
import { SelectField } from '@/ui/SelectField';
import { issueFor } from '@/shared/ValidationIssue';
import { validateAsset } from './EntityValidators';
import { DateField } from '@/ui/DateField';
import { ValueModel } from './ValueModel';
import { AssetSectionProps } from './AssetBasicsSection';

const VALUE_MODEL_OPTIONS = [
  {
    value: ValueModel.MARKET_BASED,
    label: (
      <Box>
        <Typography variant="body1" sx={{ fontWeight: 500 }}>
          Market Based
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Current market value (Stocks, Mutual Funds, REITs)
        </Typography>
      </Box>
    ),
  },
  {
    value: ValueModel.FIXED_INCOME,
    label: (
      <Box>
        <Typography variant="body1" sx={{ fontWeight: 500 }}>
          Fixed Income
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Calculated from interest rate (Fixed Deposits, Bonds)
        </Typography>
      </Box>
    ),
  },
  {
    value: ValueModel.MATURITY_BASED,
    label: (
      <Box>
        <Typography variant="body1" sx={{ fontWeight: 500 }}>
          Maturity Based
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Fixed maturity amount (Insurance, Endowments)
        </Typography>
      </Box>
    ),
  },
];

/** The value model and the fields that model needs. */
export function AssetValuationSection({ asset, onAssetChange }: AssetSectionProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const issues = validateAsset(asset);
  return (
    <Card variant="outlined" sx={{ mb: 3 }}>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
          <TrendingUp color="primary" />
          <Typography variant="h6" color="primary">
            Valuation Model
          </Typography>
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
          <Box
            sx={{
              mt: 3,
              p: 2,
              bgcolor: (theme: Theme) => alpha(theme.palette.primary.main, 0.08),
              borderRadius: 1,
            }}
          >
            <Typography
              variant="subtitle1"
              gutterBottom
              color="primary.main"
              sx={{ fontWeight: 600 }}
            >
              Fixed Income Configuration
            </Typography>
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
          <Box
            sx={{
              mt: 3,
              p: 2,
              bgcolor: (theme: Theme) => alpha(theme.palette.warning.main, 0.08),
              borderRadius: 1,
            }}
          >
            <Typography
              variant="subtitle1"
              gutterBottom
              color="warning.main"
              sx={{ fontWeight: 600 }}
            >
              Maturity Configuration
            </Typography>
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
                helperText="Expected amount to be received at maturity"
              />
            </Box>
            <NumberField
              label="Surrender value today (Optional)"
              decimals={2}
              prefix={getCurrencySymbol(asset.currency)}
              value={asset.manualValue}
              onValueChange={manualValue =>
                onAssetChange({ ...asset, manualValue, manualValueUpdatedAt: new Date() })
              }
              margin="normal"
              helperText="What the insurer would pay if you surrendered it now. Once entered, it is the policy's value from today, plus premiums paid after."
            />
          </Box>
        )}

        {asset.valueModel === ValueModel.MARKET_BASED && (
          <Box
            sx={{
              mt: 3,
              p: 2,
              bgcolor: (theme: Theme) => alpha(theme.palette.success.main, 0.08),
              borderRadius: 1,
            }}
          >
            <Typography
              variant="subtitle1"
              gutterBottom
              color="success.main"
              sx={{ fontWeight: 600 }}
            >
              Market-Based Configuration
            </Typography>
            <NumberField
              label="Current value of the whole holding (Optional)"
              decimals={2}
              prefix={getCurrencySymbol(asset.currency)}
              value={asset.manualValue}
              // 0 is a real value (written off); only an empty box is "none".
              onValueChange={manualValue =>
                onAssetChange({ ...asset, manualValue, manualValueUpdatedAt: new Date() })
              }
              margin="normal"
              placeholder="All units together, not the price per unit"
              helperText="Leave empty to configure live market data below, or enter a fixed market value"
            />
          </Box>
        )}
      </CardContent>
    </Card>
  );
}
