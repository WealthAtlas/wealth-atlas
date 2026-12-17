import { FormDialog } from '@/ui/FormDialog';
import { validateAsset } from './EntityValidators';
import { isValid } from '@/shared/ValidationIssue';
import { ValueModel } from './ValueModel';
import { Currency } from '@/shared/Currency';
import { Box } from '@mui/material';
import { IAsset } from './Asset';
import { AssetBasicsSection } from './AssetBasicsSection';
import { AssetValuationSection } from './AssetValuationSection';
import { AssetScriptSection, AssetScriptSectionProps } from './AssetScriptSection';

export interface AssetFormDialogProps {
  open: boolean;
  title: string;
  asset: IAsset;
  /** Codes the user has configured; the picker offers these. */
  currencies: Currency[];
  /** Accounts other assets already name, suggested as the user types. */
  accounts: string[];
  /** The classes managed in Settings. */
  assetClasses: string[];
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: () => void;
  onAssetChange: (asset: IAsset) => void;
  script: AssetScriptSectionProps;
  /** Units held today; undefined for a new asset or one that does not record units. */
  unitsHeld: number | undefined;
  /** Price per unit typed for the current value; while set, the value follows it. */
  unitPrice: number | undefined;
  onUnitPriceChange: (price: number | undefined) => void;
}

export function AssetFormDialog({
  open,
  title,
  currencies,
  accounts,
  assetClasses,
  asset,
  isSubmitting,
  onClose,
  onSubmit,
  onAssetChange,
  script,
  unitsHeld,
  unitPrice,
  onUnitPriceChange,
}: AssetFormDialogProps) {
  const issues = validateAsset(asset);

  return (
    <FormDialog
      open={open}
      title={title}
      subtitle="Configure your asset with valuation model and pricing details"
      canSubmit={isValid(issues)}
      issues={issues}
      submitLabel="Save"
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <Box>
        <AssetBasicsSection
          asset={asset}
          currencies={currencies}
          accounts={accounts}
          assetClasses={assetClasses}
          onAssetChange={onAssetChange}
        />
        <AssetValuationSection
          asset={asset}
          onAssetChange={onAssetChange}
          unitsHeld={unitsHeld}
          unitPrice={unitPrice}
          onUnitPriceChange={onUnitPriceChange}
        />
        {/* Live prices only make sense for a market-based asset. */}
        {asset.valueModel === ValueModel.MARKET_BASED && <AssetScriptSection {...script} />}
      </Box>
    </FormDialog>
  );
}
