import { useLoaded } from '@/app/utils/useLoaded';
import { AssetService } from '@/domain/services/AssetService';
import React, { useCallback, useState } from 'react';
import { AssetView } from '../../components/views/AssetView';

export interface AssetViewContainerProps {
  assetId: number;
  deleteAsset: (id: number) => void;
  refresh: () => void;
}

export function AssetViewContainer({ assetId, deleteAsset, refresh }: AssetViewContainerProps) {
  const [showViewTransactions, setShowViewTransactions] = useState<boolean>(false);
  const [showEditAsset, setShowEditAsset] = useState<boolean>(false);
  const [showViewSIPs, setShowViewSIPs] = useState<boolean>(false);
  const assetService = React.useMemo(() => new AssetService(), []);

  const [asset, loadAsset] = useLoaded(
    useCallback(() => assetService.getAssetById(assetId), [assetService, assetId]),
    undefined,
    'asset'
  );

  return (
    <>
      {asset && (
        <AssetView
          asset={asset}
          refresh={() => {
            loadAsset();
            refresh();
          }}
          deleteAsset={deleteAsset}
          showViewTransactions={showViewTransactions}
          showEditAsset={showEditAsset}
          showViewSIPs={showViewSIPs}
          setShowViewTransactions={setShowViewTransactions}
          setShowEditAsset={setShowEditAsset}
          setShowViewSIPs={setShowViewSIPs}
        />
      )}
    </>
  );
}
