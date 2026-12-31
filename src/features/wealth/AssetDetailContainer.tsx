import { AssetDetailPage, AssetDetailTab } from './AssetDetailPage';
import { useNotification } from '@/ui/NotificationContext';
import { useConfirmDelete } from '@/ui/useConfirmDelete';
import { useLoaded } from '@/ui/useLoaded';
import { InsightService } from '@/platform/InsightService';
import { useCurrency } from '@/ui/CurrencyContext';
import { Investment } from './Investment';
import { SIP } from './SIP';
import { AssetService } from './AssetService';
import { checkable, holdingCheck } from './HoldingCheck';
import { useClaudeCheck } from '@/ui/useClaudeCheck';
import { computeAssetHistory } from './InvestmentTimeline';
import { Logger } from '@/shared/Logger';
import { useCallback, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { AssetFormContainer } from './AssetFormContainer';
import { InvestmentFormContainer } from './InvestmentFormContainer';
import { SIPFormContainer } from './SIPFormContainer';
import { YearEndValuesFormContainer } from './YearEndValuesFormContainer';

/** `/assets/:id`: one asset, its transactions and its SIPs, loaded once and passed down. */
export function AssetDetailContainer() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const { notify } = useNotification();
  const assetService = useMemo(() => new AssetService(), []);
  const insightService = useMemo(() => new InsightService(), []);
  const [tab, setTab] = useState<AssetDetailTab>('transactions');
  const [editingAsset, setEditingAsset] = useState(false);
  const [investmentForm, setInvestmentForm] = useState<Investment | 'new'>();
  const [sipForm, setSipForm] = useState<SIP | 'new'>();
  const [editingYearEnds, setEditingYearEnds] = useState(false);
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

  const [insights, reloadInsights] = useLoaded(
    useCallback(
      () => (Number.isInteger(id) ? insightService.getFor('asset', id) : Promise.resolve([])),
      [insightService, id]
    ),
    [],
    'insights'
  );

  const { asking, failures } = useClaudeCheck(
    holdingCheck,
    useCallback(() => void reloadInsights(), [reloadInsights])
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
  const { converter } = useCurrency();
  const primary = useMemo(() => asset?.getPrimaryFigures(converter), [asset, converter]);
  const history = useMemo(() => asset && computeAssetHistory(asset, converter), [asset, converter]);

  return (
    <>
      <AssetDetailPage
        asset={asset}
        primary={primary}
        history={history}
        insights={insights}
        checkable={asset ? checkable(asset, new Date()) : 'no'}
        isAsking={asking.has(id)}
        checkFailure={failures.get(id)}
        onAskClaude={() =>
          asset &&
          void holdingCheck.check(asset).catch(error => notify((error as Error).message, 'error'))
        }
        primaryCurrency={converter.getBaseCurrency()}
        isLoading={isLoading}
        tab={tab}
        onTabChange={setTab}
        onBack={backToList}
        onEdit={() => setEditingAsset(true)}
        onDelete={() =>
          confirmDelete(
            `Delete ${asset?.name ?? 'this asset'}?`,
            'Its transactions, SIPs, goal allocations and insights are deleted with it. This cannot be undone.',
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
        onEditYearEnds={() => setEditingYearEnds(true)}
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
          {editingYearEnds && (
            <YearEndValuesFormContainer
              open
              asset={asset}
              onClose={() => {
                setEditingYearEnds(false);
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
