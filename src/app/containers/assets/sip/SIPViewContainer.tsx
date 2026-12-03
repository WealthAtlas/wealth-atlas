import { useLoaded } from '@/app/utils/useLoaded';
import { useCallback, useMemo, useState } from 'react';
import { IAsset } from '../../../../domain/entities/assets/Asset';
import { AssetService } from '../../../../domain/services/AssetService';
import { SIPView } from '../../../components/views/SIPView';

export interface SIPViewContainerProps {
  asset: IAsset;
  sipId: number;
  deleteSIP: (id: number) => void;
}

export function SIPViewContainer({ asset, sipId, deleteSIP }: SIPViewContainerProps) {
  const assetService = useMemo(() => new AssetService(), []);
  const [showTransactionEdit, setShowTransactionEdit] = useState(false);
  const [sip, reload] = useLoaded(
    useCallback(
      async () => (await assetService.getSIPsByAssetId(asset.id!)).find(row => row.id === sipId),
      [assetService, asset.id, sipId]
    ),
    undefined,
    'Failed to load SIP:'
  );

  return (
    <>
      {sip && (
        <SIPView
          sip={sip}
          showTransactionEdit={showTransactionEdit}
          deleteSIP={deleteSIP}
          refresh={reload}
          setShowTransactionEdit={setShowTransactionEdit}
          asset={asset}
        />
      )}
    </>
  );
}
