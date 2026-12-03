import { AssetDetailPage, AssetDetailTab } from '@/app/components/pages/AssetDetailPage';
import { useNotification } from '@/app/components/providers/NotificationContext';
import { useConfirmDelete } from '@/app/utils/useConfirmDelete';
import { useLoaded } from '@/app/utils/useLoaded';
import { Investment } from '@/domain/entities/assets/Investment';
import { SIP } from '@/domain/entities/assets/SIP';
import { AssetService } from '@/domain/services/AssetService';
import { Logger } from '@/domain/utils/Logger';
import { useCallback, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AssetFormContainer } from './AssetFormContainer';
import { InvestmentFormContainer } from './investment/InvestmentFormContainer';
import { SIPFormContainer } from './sip/SIPFormContainer';

/** `/assets/:id`: one asset, its transactions and its SIPs, loaded once and passed down. */
export function AssetDetailContainer() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const { notify } = useNotification();
  const assetService = useMemo(() => new AssetService(), []);
  const [tab, setTab] = useState<AssetDetailTab>('transactions');
  const [editingAsset, setEditingAsset] = useState(false);
  const [investmentForm, setInvestmentForm] = useState<Investment | 'new'>();
  const [sipForm, setSipForm] = useState<SIP | 'new'>();
  const [confirmDelete, confirmDialog] = useConfirmDelete();

  const [asset, reload, isLoading] = useLoaded(
    useCallback(
      // A malformed id is not a key Dexie accepts; it is simply no asset.
      () => (Number.isInteger(id) ? assetService.findAssetById(id) : Promise.resolve(undefined)),
      [assetService, id]
    ),
    undefined,
    'asset'
  );

  const attempt = useCallback(
    async (work: () => Promise<void>, failure: string) => {
      try {
        await work();
      } catch (error) {
        Logger.error(failure, error);
        notify(failure, 'error');
      }
    },
    [notify]
  );

  const backToList = useCallback(() => navigate('/assets'), [navigate]);

  return (
    <>
      <AssetDetailPage
        asset={asset}
        isLoading={isLoading}
        tab={tab}
        onTabChange={setTab}
        onBack={backToList}
        onEdit={() => setEditingAsset(true)}
        onDelete={() =>
          confirmDelete(
            `Delete ${asset?.name ?? 'this asset'}?`,
            'Its transactions, SIPs and goal allocations are deleted with it. This cannot be undone.',
            () =>
              void attempt(async () => {
                await assetService.deleteAsset(id);
                backToList();
              }, 'Could not delete the asset')
          )
        }
        onAddInvestment={() => setInvestmentForm('new')}
        onEditInvestment={setInvestmentForm}
        onDeleteInvestment={investmentId =>
          confirmDelete(
            'Delete this transaction?',
            "The asset's holdings and returns are recalculated without it. This cannot be undone.",
            () =>
              void attempt(async () => {
                await assetService.deleteInvestment(investmentId);
                await reload();
              }, 'Could not delete the transaction')
          )
        }
        onAddSIP={() => setSipForm('new')}
        onEditSIP={setSipForm}
        onDeleteSIP={sipId =>
          confirmDelete(
            'Delete this SIP and its history?',
            'Every transaction this SIP has generated is deleted with it. To stop future instalments and keep the history, edit the SIP and set an end date instead.',
            () =>
              void attempt(async () => {
                await assetService.deleteSIP(sipId);
                await reload();
              }, 'Could not delete the SIP')
          )
        }
      />

      {asset && (
        <>
          <AssetFormContainer
            assetToEdit={asset}
            open={editingAsset}
            onClose={() => {
              setEditingAsset(false);
              void reload();
            }}
          />
          {/* Mounted per use, so each opening starts from the row it was given. */}
          {investmentForm && (
            <InvestmentFormContainer
              open
              asset={asset}
              investmentToEdit={investmentForm === 'new' ? undefined : investmentForm}
              onClose={() => {
                setInvestmentForm(undefined);
                void reload();
              }}
            />
          )}
          {sipForm && (
            <SIPFormContainer
              open
              asset={asset}
              sipToEdit={sipForm === 'new' ? undefined : sipForm}
              onClose={() => {
                setSipForm(undefined);
                void reload();
              }}
            />
          )}
        </>
      )}
      {confirmDialog}
    </>
  );
}
