import { useConfirmDelete } from '@/app/utils/useConfirmDelete';
import { useNotification } from '@/app/components/providers/NotificationContext';
import { useLoaded } from '@/app/utils/useLoaded';
import { useCallback, useMemo, useState } from 'react';
import { IAsset } from '../../../../domain/entities/assets/Asset';
import { AssetService } from '../../../../domain/services/AssetService';
import { Logger } from '../../../../domain/utils/Logger';
import { SIPListDialog } from '../../../components/dialogs/SIPListDialog';

export interface SIPListContainerProps {
  open: boolean;
  asset: IAsset;
  onClose: () => void;
}

export function SIPListContainer({ open, asset, onClose }: SIPListContainerProps) {
  const { notify } = useNotification();
  const assetService = useMemo(() => new AssetService(), []);
  const [showAddTransaction, setShowAddTransaction] = useState(false);
  const [sips, reload] = useLoaded(
    useCallback(() => assetService.getSIPsByAssetId(asset.id!), [assetService, asset.id]),
    [],
    'SIPs'
  );

  const deleteSIP = useCallback(
    async (id: number) => {
      try {
        await assetService.deleteSIP(id);
        await reload();
      } catch (error) {
        Logger.error('Failed to delete SIP:', error);
        notify('Could not delete the SIP', 'error');
      }
    },
    [assetService, reload, notify]
  );

  const [confirmDelete, confirmDialog] = useConfirmDelete();
  const confirmDeleteSIP = useCallback(
    (id: number) =>
      confirmDelete(
        'Delete this SIP and its history?',
        'Every transaction this SIP has generated is deleted with it. To stop future instalments and keep the history, edit the SIP and set an end date instead.',
        () => void deleteSIP(id)
      ),
    [confirmDelete, deleteSIP]
  );

  return (
    <>
      <SIPListDialog
        open={open}
        asset={asset}
        sips={sips}
        showAddTransaction={showAddTransaction}
        setShowAddTransaction={setShowAddTransaction}
        deleteSIP={confirmDeleteSIP}
        onClose={onClose}
        refresh={reload}
      />
      {confirmDialog}
    </>
  );
}
