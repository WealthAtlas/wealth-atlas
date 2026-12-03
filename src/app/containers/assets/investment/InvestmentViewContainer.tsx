import { useLoaded } from '@/app/utils/useLoaded';
import { IAsset } from '@/domain/entities/assets/Asset';
import { AssetService } from '@/domain/services/AssetService';
import { useCallback, useMemo, useState } from 'react';
import { InvestmentView } from '../../../components/views/InvestmentView';

export interface InvestmentViewContainerProps {
  asset: IAsset;
  investmentId: number;
  deleteInvestment: (id: number) => void;
}

export function InvestmentViewContainer({
  asset,
  investmentId,
  deleteInvestment,
}: InvestmentViewContainerProps) {
  const assetService = useMemo(() => new AssetService(), []);
  const [showTransactionEdit, setShowTransactionEdit] = useState(false);
  const [investment, reload] = useLoaded(
    useCallback(
      async () =>
        (await assetService.getInvestmentByAssetId(asset.id!)).find(row => row.id === investmentId),
      [assetService, asset.id, investmentId]
    ),
    undefined,
    'Failed to load investment:'
  );

  return (
    <>
      {investment && (
        <InvestmentView
          asset={asset}
          investment={investment}
          showTransactionEdit={showTransactionEdit}
          deleteInvestment={deleteInvestment}
          refresh={reload}
          setShowTransactionEdit={setShowTransactionEdit}
        />
      )}
    </>
  );
}
