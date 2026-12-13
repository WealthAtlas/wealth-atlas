import { AccountBalance } from '@mui/icons-material';
import {
  Autocomplete,
  Box,
  Card,
  CardContent,
  FormControlLabel,
  Switch,
  Typography,
} from '@mui/material';
import { TextInput } from '@/ui/TextInput';
import { SelectField } from '@/ui/SelectField';
import { CurrencySelect } from '@/ui/CurrencySelect';
import { issueFor } from '@/shared/ValidationIssue';
import { AssetCategory } from '@/shared/AssetCategory';
import { AssetClass } from '@/shared/AssetClass';
import { Currency } from '@/shared/Currency';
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
  const issues = validateAsset(asset);
  const isinIssue = issueFor(issues, 'isin');
  return (
    <Card variant="outlined" sx={{ mb: 3 }}>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
          <AccountBalance color="primary" />
          <Typography variant="h6" color="primary">
            Basic Information
          </Typography>
        </Box>

        <TextInput
          label="Asset Name"
          value={asset.name}
          onChange={e => onAssetChange({ ...asset, name: e.target.value })}
          fullWidth
          margin="normal"
          required
          placeholder="e.g., Axis Bluechip Fund, HDFC Bank Stock"
          errorText={issueFor(issues, 'name')}
        />

        <TextInput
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
          <TextInput
            label="ISIN"
            value={asset.isin ?? ''}
            onChange={e => {
              const isin = e.target.value.replace(/\s/g, '').toUpperCase();
              onAssetChange({ ...asset, isin: isin === '' ? undefined : isin });
            }}
            fullWidth
            margin="normal"
            placeholder="e.g., INF879O01027"
            errorText={isinIssue}
            helperText="Optional. For funds and listed shares: on your statement or the fund factsheet"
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
            renderInput={params => (
              <TextInput
                {...params}
                label="Category"
                errorText={issueFor(issues, 'category')}
                required
              />
            )}
          />

          <CurrencySelect
            required
            value={asset.currency}
            currencies={currencies}
            errorText={issueFor(issues, 'currency')}
            onValueChange={currency => onAssetChange({ ...asset, currency })}
          />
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
            <TextInput
              {...params}
              label="Account (Optional)"
              helperText="Where it is held: Zerodha, Vanguard ISA, NRE FD"
            />
          )}
        />

        <SelectField
          required
          sx={{ mt: 2 }}
          label="Asset class"
          value={asset.assetClass ?? ''}
          errorText={issueFor(issues, 'assetClass')}
          onValueChange={assetClass => onAssetChange({ ...asset, assetClass })}
          options={Object.values(AssetClass).map(assetClass => ({
            value: assetClass,
            label: assetClass,
          }))}
          helperText="What target allocation groups it under"
        />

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
