import { PageShell } from '@/app/components/common/PageShell';
import { StatRow } from '@/app/components/common/StatRow';
import { CardSkeletons } from '@/app/components/common/CardSkeletons';
import { EmptyState } from '@/app/components/common/EmptyState';
import { UnratedCurrencyAlert } from '@/app/components/common/UnratedCurrencyAlert';
import { Currency } from '@/domain/entities/shared/Currency';
import { Asset } from '@/domain/entities/assets/Asset';
import { FileDownload } from '@mui/icons-material';
import { Button, Grid } from '@mui/material';
import { AssetFormContainer } from '../../containers/assets/AssetFormContainer';
import { AssetViewContainer } from '../../containers/assets/AssetViewContainer';
import { UIUtils } from '../../utils/UIUtils';

export interface AssetsPageProps {
  isLoading: boolean;
  assets: Asset[];
  showAddAsset: boolean;
  portfolioMetrics: {
    totalValue: number;
    totalInvested: number;
    totalProfitLoss: number;
    totalProfitLossPercentage: number;
    currency: Currency;
    unratedCurrencies: Currency[];
  };
  refresh: () => void;
  deleteAsset: (id: number) => void;
  setShowAddAsset: (show: boolean) => void;
  setShowExportDialog: (show: boolean) => void;
}

export function AssetsPage({
  isLoading,
  assets,
  showAddAsset,
  portfolioMetrics,
  refresh,
  deleteAsset,
  setShowAddAsset,
  setShowExportDialog,
}: AssetsPageProps) {
  return (
    <>
      <AssetFormContainer
        assetToEdit={undefined}
        onClose={() => {
          setShowAddAsset(false);
          refresh();
        }}
        open={showAddAsset}
      />
      <PageShell
        title="Assets"
        actions={
          <Button
            variant="outlined"
            startIcon={<FileDownload />}
            onClick={() => setShowExportDialog(true)}
          >
            Export for analysis
          </Button>
        }
        primaryAction={{ label: 'Add asset', onClick: () => setShowAddAsset(true) }}
      >
        <StatRow
          stats={[
            {
              label: 'Value',
              value: UIUtils.formatCurrency(portfolioMetrics.totalValue, portfolioMetrics.currency),
            },
            {
              label: 'Invested',
              value: UIUtils.formatCurrency(
                portfolioMetrics.totalInvested,
                portfolioMetrics.currency
              ),
            },
            {
              label: 'Gain',
              color: portfolioMetrics.totalProfitLoss >= 0 ? 'success.main' : 'error.main',
              value: `${UIUtils.formatCurrency(
                portfolioMetrics.totalProfitLoss,
                portfolioMetrics.currency
              )} (${UIUtils.formatPercentage(portfolioMetrics.totalProfitLossPercentage)})`,
            },
          ]}
        />

        <UnratedCurrencyAlert currencies={portfolioMetrics.unratedCurrencies} subject="Assets" />

        <Grid container spacing={3}>
          {isLoading && <CardSkeletons wide />}
          {assets.map(asset => (
            <AssetViewContainer
              key={asset.id}
              assetId={asset.id!}
              deleteAsset={deleteAsset}
              refresh={refresh}
            />
          ))}
        </Grid>

        {!isLoading && assets.length === 0 && (
          <EmptyState
            title="No assets yet"
            actionLabel="Add asset"
            onAction={() => setShowAddAsset(true)}
          >
            Add a fund, stock, deposit or property to start tracking what you own.
          </EmptyState>
        )}
      </PageShell>
    </>
  );
}
