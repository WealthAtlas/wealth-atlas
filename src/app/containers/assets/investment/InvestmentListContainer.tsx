import { useLoaded } from '@/app/utils/useLoaded';
import { InvestmentListDialog } from '@/app/components/dialogs/InvestmentListDialog';
import { IAsset } from '@/domain/entities/assets/Asset';
import { AssetService } from '@/domain/services/AssetService';
import { useCallback, useMemo, useState } from 'react';
import { Logger } from '../../../../domain/utils/Logger';

export interface InvestmentListContainerProps {
  open: boolean;
  asset: IAsset;
  onClose: () => void;
}

export function InvestmentListContainer({ open, asset, onClose }: InvestmentListContainerProps) {
  const assetService = useMemo(() => new AssetService(), []);
  const [showAddTransaction, setShowAddTransaction] = useState(false);
  const [investments, reload] = useLoaded(
    useCallback(() => assetService.getInvestmentByAssetId(asset.id!), [assetService, asset.id]),
    [],
    'Failed to load investments:'
  );

  const deleteInvestment = useCallback(
    async (id: number) => {
      try {
        await assetService.deleteInvestment(id);
        await reload();
      } catch (error) {
        Logger.error('Failed to delete investment:', error);
      }
    },
    [assetService, reload]
  );

  return (
    <InvestmentListDialog
      open={open}
      asset={asset}
      investments={investments}
      showAddTransaction={showAddTransaction}
      setShowAddTransaction={setShowAddTransaction}
      deleteInvestment={deleteInvestment}
      onClose={onClose}
      refresh={reload}
    />
  );
}
