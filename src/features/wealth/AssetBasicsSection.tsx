import { AccountBalance } from '@mui/icons-material';
import {
  Box,
  Card,
  CardContent,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  Typography,
} from '@mui/material';
import { AssetCategory } from '@/shared/AssetCategory';
import { Currency, getCurrencySymbol } from '@/shared/Currency';
import { IAsset } from './Asset';
import { validateAsset } from './EntityValidators';
import { ValueModel } from './ValueModel';

export interface AssetSectionProps {
  asset: IAsset;
  onAssetChange: (asset: IAsset) => void;
}

/** Name, description, ISIN (market-priced assets), category and currency. */
export function AssetBasicsSection({
  asset,
  currencies,
  onAssetChange,
}: AssetSectionProps & { currencies: Currency[] }) {
  const isinIssue = validateAsset(asset).find(issue => issue.field === 'isin');
  return (
    <Card variant="outlined" sx={{ mb: 3 }}>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
          <AccountBalance color="primary" />
          <Typography variant="h6" color="primary">
            Basic Information
          </Typography>
        </Box>

        <TextField
          label="Asset Name"
          value={asset.name}
          onChange={e => onAssetChange({ ...asset, name: e.target.value })}
          fullWidth
          margin="normal"
          required
          placeholder="e.g., Axis Bluechip Fund, HDFC Bank Stock"
          error={asset.name.trim() === ''}
          helperText={asset.name.trim() === '' ? 'Asset name is required' : ''}
        />

        <TextField
          label="Description"
          value={asset.description}
          onChange={e => onAssetChange({ ...asset, description: e.target.value })}
          fullWidth
          margin="normal"
          multiline
          rows={2}
          placeholder="Optional details about this asset"
        />

        {/* Market-priced only; a bad ISIN left from a model switch stays visible, never a hidden blocker. */}
        {(asset.valueModel === ValueModel.MARKET_BASED || isinIssue !== undefined) && (
          <TextField
            label="ISIN"
            value={asset.isin ?? ''}
            onChange={e => {
              const isin = e.target.value.replace(/\s/g, '').toUpperCase();
              onAssetChange({ ...asset, isin: isin === '' ? undefined : isin });
            }}
            fullWidth
            margin="normal"
            placeholder="e.g., INF879O01027"
            error={isinIssue !== undefined}
            helperText={
              isinIssue?.message ??
              'Optional. For funds and listed shares: on your statement or the fund factsheet'
            }
          />
        )}

        <Box sx={{ display: 'flex', gap: 2, mt: 2 }}>
          <FormControl fullWidth required>
            <InputLabel>Category</InputLabel>
            <Select
              value={asset.category}
              label="Category"
              onChange={e => onAssetChange({ ...asset, category: e.target.value })}
              MenuProps={{ disablePortal: true }}
            >
              {Object.values(AssetCategory).map(category => (
                <MenuItem key={category} value={category}>
                  {category}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl fullWidth required>
            <InputLabel>Currency</InputLabel>
            <Select
              value={asset.currency}
              label="Currency"
              onChange={e => onAssetChange({ ...asset, currency: e.target.value as Currency })}
              MenuProps={{ disablePortal: true }}
            >
              {currencies.map(code => (
                <MenuItem key={code} value={code}>
                  {code} - {getCurrencySymbol(code)}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>
      </CardContent>
    </Card>
  );
}
