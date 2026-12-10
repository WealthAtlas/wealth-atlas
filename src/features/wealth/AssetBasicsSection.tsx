import { AccountBalance } from '@mui/icons-material';
import {
  Autocomplete,
  Box,
  Card,
  CardContent,
  FormControl,
  FormControlLabel,
  FormHelperText,
  InputLabel,
  MenuItem,
  Select,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { AssetCategory } from '@/shared/AssetCategory';
import { AssetClass } from '@/shared/AssetClass';
import { Currency, getCurrencySymbol } from '@/shared/Currency';
import { IAsset } from './Asset';
import { validateAsset } from './EntityValidators';
import { ValueModel } from './ValueModel';

export interface AssetSectionProps {
  asset: IAsset;
  onAssetChange: (asset: IAsset) => void;
}

/** Name, description, ISIN (market-priced assets), category, asset class and currency. */
export function AssetBasicsSection({
  asset,
  currencies,
  onAssetChange,
  accounts,
}: AssetSectionProps & { currencies: Currency[]; accounts: string[] }) {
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
          {/* Free text: a label of the user's own (ISA, NRE FD) is kept, the built-ins are suggestions. */}
          <Autocomplete
            freeSolo
            disablePortal
            fullWidth
            options={Object.values(AssetCategory)}
            inputValue={asset.category}
            onInputChange={(_, category) => onAssetChange({ ...asset, category })}
            renderInput={params => <TextField {...params} label="Category" required />}
          />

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

        <Autocomplete
          freeSolo
          disablePortal
          fullWidth
          options={accounts}
          inputValue={asset.account ?? ''}
          // Empty is "none", so an untouched form saves exactly the row it loaded.
          onInputChange={(_, account) =>
            onAssetChange({ ...asset, account: account === '' ? undefined : account })
          }
          sx={{ mt: 2 }}
          renderInput={params => (
            <TextField
              {...params}
              label="Account (Optional)"
              helperText="Where it is held: Zerodha, Vanguard ISA, NRE FD"
            />
          )}
        />

        <FormControl fullWidth required sx={{ mt: 2 }}>
          <InputLabel>Asset class</InputLabel>
          <Select
            value={asset.assetClass ?? ''}
            label="Asset class"
            onChange={e => onAssetChange({ ...asset, assetClass: e.target.value as AssetClass })}
            MenuProps={{ disablePortal: true }}
          >
            {Object.values(AssetClass).map(assetClass => (
              <MenuItem key={assetClass} value={assetClass}>
                {assetClass}
              </MenuItem>
            ))}
          </Select>
          <FormHelperText>What target allocation groups it under</FormHelperText>
        </FormControl>

        <FormControlLabel
          sx={{ mt: 1 }}
          control={
            <Switch
              checked={asset.excludeFromAllocation ?? false}
              onChange={e => onAssetChange({ ...asset, excludeFromAllocation: e.target.checked })}
            />
          }
          label="Leave out of target allocation (e.g. inherited land, jewellery)"
        />
      </CardContent>
    </Card>
  );
}
