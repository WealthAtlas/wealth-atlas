import { useDraft } from '@/ui/useDraft';
import { useSave } from '@/ui/useSave';
import { useLoaded } from '@/ui/useLoaded';
import { useCurrency } from '@/ui/CurrencyContext';
import { AssetFormDialog } from './AssetFormDialog';
import { Asset, IAsset } from './Asset';
import { defaultValueModel, ValueModel } from './ValueModel';
import { assetClassForCategory } from '@/shared/AssetClass';
import { AssetService } from './AssetService';
import React, { useCallback, useEffect, useState } from 'react';
import { scriptTemplates } from './ScriptTemplate';
import { round } from '@/shared/MoneyFormat';
import { ScriptTestResult } from './AssetScriptSection';

export interface AssetFormContainer {
  open: boolean;
  assetToEdit: Asset | undefined;
  onClose: () => void;
}

export function AssetFormContainer({ open, assetToEdit, onClose }: AssetFormContainer) {
  const { baseCurrency, currencies } = useCurrency();
  const initialAsset: IAsset = React.useMemo(
    () => ({
      id: assetToEdit?.id,
      name: assetToEdit?.name || '',
      description: assetToEdit?.description || '',
      category: assetToEdit?.category || '',
      assetClass: assetToEdit?.assetClass,
      // The entity reads an absent flag as false; keep it absent so an unedited save stays a no-op.
      excludeFromAllocation: assetToEdit?.excludeFromAllocation || undefined,
      account: assetToEdit?.account,
      currency: assetToEdit?.currency || baseCurrency,
      isin: assetToEdit?.isin,
      manualValue: assetToEdit?.manualValue,
      manualValueUpdatedAt: assetToEdit?.manualValueUpdatedAt,
      script: assetToEdit?.script,
      scriptValue: assetToEdit?.scriptValue,
      scriptValueUpdatedAt: assetToEdit?.scriptValueUpdatedAt,
      interestRate: assetToEdit?.interestRate,
      maturityAmount: assetToEdit?.maturityAmount,
      maturityDate: assetToEdit?.maturityDate,
      valueModel: assetToEdit?.valueModel || ValueModel.MARKET_BASED,
    }),
    [assetToEdit, baseCurrency]
  );

  const [asset, setAsset] = useDraft(open, initialAsset);

  // A new asset's value model and class follow its category until the user picks one.
  const [valueModelChosen, setValueModelChosen] = useState(false);
  const [assetClassChosen, setAssetClassChosen] = useState(false);
  // A price per unit typed for the current value; never stored, only fills in the total.
  const [unitPrice, setUnitPrice] = useState<number | undefined>(undefined);
  const unitsHeld = assetToEdit?.getCurrentHoldings();
  useEffect(() => {
    if (open) {
      setValueModelChosen(false);
      setAssetClassChosen(false);
      setUnitPrice(undefined);
    }
  }, [open]);

  const handleUnitPriceChange = (price: number | undefined) => {
    setUnitPrice(price);
    if (price !== undefined && unitsHeld)
      setAsset({
        ...asset,
        manualValue: round(price * unitsHeld),
        manualValueUpdatedAt: new Date(),
      });
  };

  const handleAssetChange = (next: IAsset) => {
    if (next.valueModel !== asset.valueModel) {
      setValueModelChosen(true);
    } else if (!assetToEdit && !valueModelChosen && next.category !== asset.category) {
      next = { ...next, valueModel: defaultValueModel(next.category) };
    }
    if (next.assetClass !== asset.assetClass) {
      setAssetClassChosen(true);
    } else if (!assetToEdit && !assetClassChosen && next.category !== asset.category) {
      next = { ...next, assetClass: assetClassForCategory(next.category) };
    }
    setAsset(next);
  };

  const assetService = React.useMemo(() => new AssetService(), []);
  const [accounts] = useLoaded(
    // Reloaded per opening: the dialog stays mounted, and an account added last time must be offered.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useCallback(() => assetService.getAccounts(), [assetService, open]),
    [],
    'accounts'
  );

  const { isSubmitting, save } = useSave(onClose, 'asset');

  const testScript = async () => {
    const result = await assetService.testScript(asset);
    if (result.value !== undefined) {
      setAsset(prev => ({
        ...prev,
        scriptValue: result.value,
        scriptValueUpdatedAt: result.scriptValueUpdatedAt,
      }));
    }
    return result;
  };

  // The script section's own state: it lives here, not in the view, and so survives a
  // value-model switch that hides the section.
  const [scriptSectionOpen, setScriptSectionOpen] = useState(false);
  const [isTestingScript, setIsTestingScript] = useState(false);
  const [scriptTestResult, setScriptTestResult] = useState<ScriptTestResult | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState('');

  const handleTestScript = async () => {
    if (!asset.script || asset.script.trim() === '') {
      setScriptTestResult({
        success: false,
        error: 'No script to test. Please enter a script first.',
      });
      return;
    }

    setIsTestingScript(true);
    setScriptTestResult(null);

    try {
      const result = await testScript();
      setScriptTestResult(
        result.error
          ? { success: false, error: result.error }
          : { success: true, value: result.value }
      );
    } finally {
      setIsTestingScript(false);
    }
  };

  const handleTemplateSelection = (templateKey: string) => {
    if (!templateKey) return;

    const template = scriptTemplates[templateKey as keyof typeof scriptTemplates];
    if (template) {
      setAsset({ ...asset, script: template.template });
      setScriptTestResult(null);
    }
    setSelectedTemplate('');
  };

  const handleScriptChange = (newScript: string) => {
    setAsset({ ...asset, script: newScript === '' ? undefined : newScript });
    setScriptTestResult(null);
  };

  const title = assetToEdit ? 'Edit Asset' : 'Add New Asset';

  return (
    <AssetFormDialog
      currencies={currencies}
      accounts={accounts}
      open={open}
      title={title}
      asset={asset}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSubmit={() =>
        save(async () => {
          if (assetToEdit) {
            await assetService.updateAsset(asset);
          } else {
            await assetService.createAsset(asset);
          }
        })
      }
      onAssetChange={handleAssetChange}
      unitsHeld={unitsHeld}
      unitPrice={unitPrice}
      onUnitPriceChange={handleUnitPriceChange}
      script={{
        script: asset.script,
        scriptSectionOpen,
        isTestingScript,
        scriptTestResult,
        selectedTemplate,
        onToggle: () => setScriptSectionOpen(!scriptSectionOpen),
        onTemplateSelection: handleTemplateSelection,
        onScriptChange: handleScriptChange,
        onTestScript: () => void handleTestScript(),
        onDismissResult: () => setScriptTestResult(null),
      }}
    />
  );
}
