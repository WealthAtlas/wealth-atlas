import { useConfirmDelete } from '@/app/utils/useConfirmDelete';
import { useNotification } from '@/app/components/providers/NotificationContext';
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
  const { notify } = useNotification();
  const assetService = useMemo(() => new AssetService(), []);
  const [showAddTransaction, setShowAddTransaction] = useState(false);
  const [investments, reload] = useLoaded(
    useCallback(() => assetService.getInvestmentByAssetId(asset.id!), [assetService, asset.id]),
    [],
    'transactions'
  );

  const deleteInvestment = useCallback(
    async (id: number) => {
      try {
        await assetService.deleteInvestment(id);
        await reload();
      } catch (error) {
        Logger.error('Failed to delete investment:', error);
        notify('Could not delete the investment', 'error');
      }
    },
    [assetService, reload, notify]
  );

  const [confirmDelete, confirmDialog] = useConfirmDelete();
  const confirmDeleteInvestment = useCallback(
    (id: number) =>
      confirmDelete(
        'Delete this transaction?',
        "The asset's holdings and returns are recalculated without it. This cannot be undone.",
        () => void deleteInvestment(id)
      ),
    [confirmDelete, deleteInvestment]
  );

  return (
    <>
      <InvestmentListDialog
        open={open}
        asset={asset}
        investments={investments}
        showAddTransaction={showAddTransaction}
        setShowAddTransaction={setShowAddTransaction}
        deleteInvestment={confirmDeleteInvestment}
        onClose={onClose}
        refresh={reload}
      />
      {confirmDialog}
    </>
  );
}
