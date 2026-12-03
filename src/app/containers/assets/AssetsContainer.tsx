import { AssetsPage } from '@/app/components/pages/AssetsPage';
import { useCurrency } from '@/app/components/providers/CurrencyContext';
import { AssetGroup, AssetSort, AssetSortKey } from '@/app/components/views/AssetTableView';
import { useLoaded } from '@/app/utils/useLoaded';
import { Asset } from '@/domain/entities/assets/Asset';
import { AssetService, computeAssetPortfolioTotals } from '@/domain/services/AssetService';
import { CurrencyConverter } from '@/domain/entities/shared/CurrencyConverter';
import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ExportPortfolioContainer } from './ExportPortfolioContainer';

/** Money columns compare in the base currency, so a large INR holding does not outrank a USD one by its digits. */
function sortKey(asset: Asset, key: AssetSortKey, converter: CurrencyConverter): number | string {
  switch (key) {
    case 'name':
      return asset.name.toLocaleLowerCase();
    case 'value':
      return converter.toBase(asset.getValue() ?? 0, asset.currency);
    case 'invested':
      return converter.toBase(asset.getTotalInvestedAmount(), asset.currency);
    case 'gain':
      return converter.toBase(asset.getProfitLoss() ?? 0, asset.currency);
    case 'irr':
      return asset.getIRR() ?? Number.NEGATIVE_INFINITY;
  }
}

export function AssetsContainer() {
  const navigate = useNavigate();
  const { converter } = useCurrency();
  const assetService = useMemo(() => new AssetService(), []);
  const [showAddAsset, setShowAddAsset] = useState(false);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState<AssetSort>({ key: 'value', direction: 'desc' });

  const [assets, loadAssets, isLoading] = useLoaded(
    useCallback(() => assetService.getAssets(), [assetService]),
    [],
    'assets'
  );

  const portfolioMetrics = useMemo(
    () => computeAssetPortfolioTotals(assets, converter),
    [assets, converter]
  );

  const categories = useMemo(
    () => [...new Set(assets.map(asset => asset.category))].sort(),
    [assets]
  );

  const groups = useMemo((): AssetGroup[] => {
    const needle = search.trim().toLocaleLowerCase();
    const sign = sort.direction === 'asc' ? 1 : -1;
    const visible = assets
      .filter(asset => !category || asset.category === category)
      .filter(
        asset =>
          !needle ||
          asset.name.toLocaleLowerCase().includes(needle) ||
          (asset.description ?? '').toLocaleLowerCase().includes(needle)
      )
      // Keyed once per asset: IRR is an iterative solve, too slow to redo per comparison.
      .map(asset => ({ asset, key: sortKey(asset, sort.key, converter) }))
      .sort((a, b) => (a.key < b.key ? -sign : a.key > b.key ? sign : 0))
      .map(({ asset }) => asset);

    const byCategory = new Map<string, Asset[]>();
    for (const asset of visible) {
      byCategory.set(asset.category, [...(byCategory.get(asset.category) ?? []), asset]);
    }
    return [...byCategory]
      .map(([name, members]) => ({
        category: name,
        assets: members,
        totalValue: computeAssetPortfolioTotals(members, converter).totalValue,
      }))
      .sort((a, b) => b.totalValue - a.totalValue);
  }, [assets, category, search, sort, converter]);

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
        portfolioMetrics={portfolioMetrics}
        categories={categories}
        category={category}
        search={search}
        sort={sort}
        showAddAsset={showAddAsset}
        onCategoryChange={setCategory}
        onSearchChange={setSearch}
        onSort={onSort}
        onOpen={id => navigate(`/assets/${id}`)}
        refresh={loadAssets}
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
