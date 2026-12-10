import { TrendingUp } from '@mui/icons-material';
import {
  alpha,
  Box,
  Card,
  CardContent,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  Theme,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { AmountField } from '@/ui/AmountField';
import { UIUtils } from '@/ui/UIUtils';
import { parseUtcDay } from '@/shared/DateUtils';
import { ValueModel } from './ValueModel';
import { AssetSectionProps } from './AssetBasicsSection';

/** The value model and the fields that model needs. */
export function AssetValuationSection({ asset, onAssetChange }: AssetSectionProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  return (
    <Card variant="outlined" sx={{ mb: 3 }}>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
          <TrendingUp color="primary" />
          <Typography variant="h6" color="primary">
            Valuation Model
          </Typography>
        </Box>

        <FormControl fullWidth margin="normal" required>
          <InputLabel>Pricing Model</InputLabel>
          <Select
            value={asset.valueModel}
            label="Pricing Model"
            onChange={e => onAssetChange({ ...asset, valueModel: e.target.value as ValueModel })}
            MenuProps={{ disablePortal: true }}
          >
            <MenuItem value={ValueModel.MARKET_BASED}>
              <Box>
                <Typography variant="body1" sx={{ fontWeight: 500 }}>
                  Market Based
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Current market value (Stocks, Mutual Funds, REITs)
                </Typography>
              </Box>
            </MenuItem>
            <MenuItem value={ValueModel.FIXED_INCOME}>
              <Box>
                <Typography variant="body1" sx={{ fontWeight: 500 }}>
                  Fixed Income
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Calculated from interest rate (Fixed Deposits, Bonds)
                </Typography>
              </Box>
            </MenuItem>
            <MenuItem value={ValueModel.MATURITY_BASED}>
              <Box>
                <Typography variant="body1" sx={{ fontWeight: 500 }}>
                  Maturity Based
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Fixed maturity amount (Insurance, Endowments)
                </Typography>
              </Box>
            </MenuItem>
          </Select>
        </FormControl>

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
            <TextField
              label="Annual Interest Rate (%)"
              value={asset.interestRate || ''}
              onChange={e =>
                onAssetChange({
                  ...asset,
                  interestRate: parseFloat(e.target.value) || undefined,
                })
              }
              type="number"
              fullWidth
              margin="normal"
              required
              placeholder="e.g., 7.5"
              inputProps={{ min: 0, max: 100, step: 0.1 }}
              error={!asset.interestRate || asset.interestRate <= 0}
              helperText="The effective annual rate, in percent"
            />
            <TextField
              label="Maturity Date (Optional)"
              value={UIUtils.formatDateForInput(asset.maturityDate)}
              onChange={e => onAssetChange({ ...asset, maturityDate: parseUtcDay(e.target.value) })}
              type="date"
              fullWidth
              margin="normal"
              InputLabelProps={{ shrink: true }}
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
              <TextField
                label="Maturity Date"
                value={UIUtils.formatDateForInput(asset.maturityDate)}
                onChange={e =>
                  onAssetChange({
                    ...asset,
                    maturityDate: parseUtcDay(e.target.value),
                  })
                }
                type="date"
                fullWidth
                margin="normal"
                required
                InputLabelProps={{ shrink: true }}
                error={!asset.maturityDate}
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
                error={!asset.maturityAmount || asset.maturityAmount <= 0}
                helperText="Expected amount to be received at maturity"
              />
            </Box>
            <TextField
              label="Surrender value today (Optional)"
              value={asset.manualValue ?? ''}
              onChange={e =>
                onAssetChange({
                  ...asset,
                  manualValue: e.target.value === '' ? undefined : Number(e.target.value),
                  manualValueUpdatedAt: new Date(),
                })
              }
              type="number"
              fullWidth
              margin="normal"
              inputProps={{ min: 0, step: 0.01 }}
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
            <TextField
              label="Current value of the whole holding (Optional)"
              value={asset.manualValue ?? ''}
              onChange={e =>
                onAssetChange({
                  ...asset,
                  // 0 is a real value (written off); only an empty box is "none".
                  manualValue: e.target.value === '' ? undefined : Number(e.target.value),
                  manualValueUpdatedAt: new Date(),
                })
              }
              type="number"
              fullWidth
              margin="normal"
              placeholder="All units together, not the price per unit"
              inputProps={{ min: 0, step: 0.01 }}
              helperText="Leave empty to configure live market data below, or enter a fixed market value"
            />
          </Box>
        )}
      </CardContent>
    </Card>
  );
}
