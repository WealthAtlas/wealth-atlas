import { hasRunnerKey } from '@/platform/Runner';
import { AssetFormContainer } from './AssetFormContainer';
import { AssetGrouping, AssetsPage } from './AssetsPage';
import { useCurrency } from '@/ui/CurrencyContext';
import { AssetGroup, AssetSort, AssetSortKey } from './AssetTableView';
import { InsightService } from '@/platform/InsightService';
import { IInsight, leadingInsight } from '@/shared/Insight';
import { useNotification } from '@/ui/NotificationContext';
import { useLoaded } from '@/ui/useLoaded';
import { Asset, PrimaryFigures } from './Asset';
import { AssetService, computeAssetPortfolioTotals } from './AssetService';
import { checkable, holdingCheck } from './HoldingCheck';
import { ReviewDialog } from './ReviewDialog';
import { REVIEW } from './ReviewDraft';
import { reviewCheck, reviewInvestments } from './ReviewCheck';
import { useClaudeCheck } from '@/ui/useClaudeCheck';
import { findPossibleDuplicates } from './AssetDuplicates';
import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';

/** Money columns compare in the base currency, so a large INR holding does not outrank a USD one by its digits. */
function sortKey(
  asset: Asset,
  key: AssetSortKey,
  figures: PrimaryFigures | undefined
): number | string {
  switch (key) {
    case 'name':
      return asset.name.toLocaleLowerCase();
    case 'value':
      return figures?.value ?? 0;
    case 'invested':
      return figures?.invested ?? 0;
    case 'gain':
      return figures?.profitLoss ?? 0;
    case 'irr':
      // A holding under a year has no yearly rate to rank by.
      return asset.getReturnSince()
        ? Number.NEGATIVE_INFINITY
        : (figures?.irr ?? Number.NEGATIVE_INFINITY);
  }
}

const NO_INSIGHTS = new Map<number, IInsight[]>();

export function AssetsContainer({
  reviewRules,
}: {
  /** The user's own rules for the review, from their plan. */
  reviewRules: () => Promise<string>;
}) {
  const navigate = useNavigate();
  const { converter } = useCurrency();
  const assetService = useMemo(() => new AssetService(), []);
  const insightService = useMemo(() => new InsightService(), []);
  const [showAddAsset, setShowAddAsset] = useState(false);
  const [search, setSearch] = useState('');
  const [assetClass, setAssetClass] = useState('');
  const [sort, setSort] = useState<AssetSort>({ key: 'value', direction: 'desc' });
  const [showClosed, setShowClosed] = useState(false);
  const [groupBy, setGroupBy] = useState<AssetGrouping>('none');

  const [assets, loadAssets, isLoading] = useLoaded(
    useCallback(() => assetService.getAssets(), [assetService]),
    [],
    'assets'
  );

  const [insights, reloadInsights] = useLoaded(
    useCallback(() => insightService.getAll('asset'), [insightService]),
    NO_INSIGHTS,
    'insights'
  );
  const [onPortfolio, reloadPortfolio] = useLoaded(
    useCallback(() => insightService.getFor('portfolio'), [insightService]),
    [],
    'insights'
  );
  const { notify } = useNotification();
  const onAnswer = useCallback(() => {
    void reloadInsights();
    void reloadPortfolio();
  }, [reloadInsights, reloadPortfolio]);
  const { asking: checking } = useClaudeCheck(holdingCheck, onAnswer);
  const { asking: reviewing } = useClaudeCheck(reviewCheck, onAnswer);
  const asking = useMemo(() => new Set([...checking, ...reviewing]), [checking, reviewing]);

  /** The new money typed in the review's dialog; undefined while it is closed. */
  const [newMoney, setNewMoney] = useState<number>();
  const [isReviewing, setIsReviewing] = useState(false);
  const review = async (amount: number) => {
    setNewMoney(undefined);
    setIsReviewing(true);
    try {
      const { checked, failures } = await reviewInvestments({
        amount,
        rules: await reviewRules(),
        converter,
        onDrafts: () => {
          void reloadInsights();
          void reloadPortfolio();
        },
      });
      if (failures.length === 0) notify('The review is done', 'success');
      else
        notify(
          `The review is done, but Claude could not look up ${failures.length} of ${checked}. ${failures[0]}`,
          'error'
        );
    } catch (error) {
      notify((error as Error).message, 'error');
    } finally {
      setIsReviewing(false);
    }
  };
  const toCheck = useMemo(() => {
    const now = new Date();
    return assets.filter(asset => checkable(asset, now) === 'yes');
  }, [assets]);
  const checkAll = async () => {
    const results = await Promise.allSettled(toCheck.map(asset => holdingCheck.check(asset)));
    const failed = results.filter(result => result.status === 'rejected');
    if (failed.length === 0) notify(`Claude checked ${toCheck.length} holdings`, 'success');
    else {
      const why = (failed[0].reason as Error).message;
      notify(
        `Claude checked ${toCheck.length - failed.length} of ${toCheck.length}. ${why}`,
        'error'
      );
    }
  };
  const insightsOf = useCallback(
    (asset: Asset) => {
      const all = insights.get(asset.id!) ?? [];
      const others = all.filter(({ topic }) => topic !== REVIEW);
      const leading = leadingInsight(others, new Date());
      return [...all.filter(({ topic }) => topic === REVIEW), ...(leading ? [leading] : [])];
    },
    [insights]
  );

  const portfolioMetrics = useMemo(
    () => computeAssetPortfolioTotals(assets, converter),
    [assets, converter]
  );

  const closed = useMemo(() => {
    const now = new Date();
    return new Set(assets.filter(asset => asset.getStatus(now) === 'closed'));
  }, [assets]);

  // A closed holding is worth nothing, so a second record of it double-counts nothing.
  const duplicates = useMemo(
    () => findPossibleDuplicates(assets.filter(asset => !closed.has(asset))),
    [assets, closed]
  );

  /** The value in the base currency; undefined with no value or no rate, never a guessed 0. */
  const toBase = useCallback(
    (asset: Asset) => {
      const value = asset.getValue();
      return value === undefined || !converter.hasRate(asset.currency)
        ? undefined
        : converter.toBase(value, asset.currency);
    },
    [converter]
  );

  // Once per asset per load: each walks the transactions and may solve an IRR.
  const figures = useMemo(
    () => new Map(assets.map(asset => [asset, asset.getPrimaryFigures(converter)])),
    [assets, converter]
  );
  const primary = useCallback((asset: Asset) => figures.get(asset), [figures]);

  const assetClasses = useMemo(
    () => [...new Set(assets.map(asset => asset.assetClass))].sort(),
    [assets]
  );

  const canGroupByAccount = useMemo(() => assets.some(asset => asset.account), [assets]);
  // Once no asset names an account, that choice is gone: fall back rather than show one group.
  const grouping = groupBy === 'account' && !canGroupByAccount ? 'none' : groupBy;

  const groups = useMemo((): AssetGroup[] => {
    const needle = search.trim().toLocaleLowerCase();
    const sign = sort.direction === 'asc' ? 1 : -1;
    const visible = assets
      .filter(asset => showClosed || !closed.has(asset))
      .filter(asset => !assetClass || asset.assetClass === assetClass)
      .filter(
        asset =>
          !needle ||
          asset.name.toLocaleLowerCase().includes(needle) ||
          (asset.description ?? '').toLocaleLowerCase().includes(needle)
      )
      // Keyed once per asset: IRR is an iterative solve, too slow to redo per comparison.
      .map(asset => ({ asset, key: sortKey(asset, sort.key, figures.get(asset)) }))
      .sort((a, b) => (a.key < b.key ? -sign : a.key > b.key ? sign : 0))
      .map(({ asset }) => asset);

    const byName = new Map<string, Asset[]>();
    for (const asset of visible) {
      const name = {
        none: '',
        assetClass: asset.assetClass,
        account: asset.account ?? 'No account',
      }[grouping];
      byName.set(name, [...(byName.get(name) ?? []), asset]);
    }
    return [...byName]
      .map(([name, members]) => ({
        name,
        assets: members,
        totalValue: computeAssetPortfolioTotals(members, converter).totalValue,
      }))
      .sort((a, b) => b.totalValue - a.totalValue);
  }, [assets, closed, showClosed, assetClass, search, sort, converter, figures, grouping]);

  const onSort = useCallback(
    (key: AssetSortKey) =>
      setSort(current =>
        current.key === key
          ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
          : { key, direction: key === 'name' ? 'asc' : 'desc' }
      ),
    []
  );

  return (
    <>
      <AssetsPage
        isLoading={isLoading}
        hasAssets={assets.length > 0}
        groups={groups}
        primary={primary}
        insightsOf={insightsOf}
        review={onPortfolio.find(({ topic }) => topic === REVIEW)}
        onOpenReview={() => navigate('/plan')}
        isReviewing={isReviewing || reviewing.size > 0}
        onReview={hasRunnerKey() ? () => setNewMoney(0) : undefined}
        asking={asking}
        checkableCount={hasRunnerKey() ? toCheck.length : 0}
        onCheckAll={() => void checkAll()}
        portfolioMetrics={portfolioMetrics}
        assetClasses={assetClasses}
        assetClass={assetClass}
        search={search}
        sort={sort}
        onAssetClassChange={setAssetClass}
        groupBy={grouping}
        canGroupByAccount={canGroupByAccount}
        onGroupByChange={setGroupBy}
        onSearchChange={setSearch}
        onSort={onSort}
        closedCount={closed.size}
        showClosed={showClosed}
        onShowClosedChange={setShowClosed}
        duplicates={duplicates}
        toBase={toBase}
        onOpen={id => navigate(`/assets/${id}`)}
        onAdd={() => setShowAddAsset(true)}
      />
      {newMoney !== undefined && (
        <ReviewDialog
          amount={newMoney}
          currency={converter.getBaseCurrency()}
          onChange={setNewMoney}
          onClose={() => setNewMoney(undefined)}
          onReview={() => void review(Math.round(newMoney))}
        />
      )}
      <AssetFormContainer
        open={showAddAsset}
        assetToEdit={undefined}
        onClose={() => {
          setShowAddAsset(false);
          void loadAssets();
        }}
      />
    </>
  );
}
