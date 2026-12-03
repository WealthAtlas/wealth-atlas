import { useNotification } from '@/app/components/providers/NotificationContext';
import { useCurrency } from '@/app/components/providers/CurrencyContext';
import { useLoaded } from '@/app/utils/useLoaded';
import { AssetsPage } from '@/app/components/pages/AssetsPage';
import { AssetService, computeAssetPortfolioTotals } from '@/domain/services/AssetService';
import { Logger } from '@/domain/utils/Logger';
import React, { useCallback } from 'react';
import { ExportPortfolioContainer } from './ExportPortfolioContainer';

export function AssetsContainer() {
  const { notify } = useNotification();
  const { converter } = useCurrency();
  const [showAddAsset, setShowAddAsset] = React.useState(false);
  const [showExportDialog, setShowExportDialog] = React.useState(false);
  const assetService = React.useMemo(() => new AssetService(), []);
  const [assets, loadAssets, isLoading] = useLoaded(
    useCallback(() => assetService.getAssets(), [assetService]),
    [],
    'assets'
  );

  const deleteAsset = useCallback(
    async (id: number) => {
      try {
        await assetService.deleteAsset(id);
        await loadAssets();
      } catch (error) {
        Logger.error('Failed to delete asset:', error);
        notify('Could not delete the asset', 'error');
      }
    },
    [assetService, loadAssets, notify]
  );

  const portfolioMetrics = React.useMemo(
    () => computeAssetPortfolioTotals(assets, converter),
    [assets, converter]
  );

  return (
    <>
      <AssetsPage
        isLoading={isLoading}
        assets={assets}
        portfolioMetrics={portfolioMetrics}
        showAddAsset={showAddAsset}
        refresh={loadAssets}
        deleteAsset={deleteAsset}
        setShowAddAsset={setShowAddAsset}
        setShowExportDialog={setShowExportDialog}
      />
      <ExportPortfolioContainer
        open={showExportDialog}
        onClose={() => setShowExportDialog(false)}
      />
    </>
  );
}
