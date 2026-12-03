import { CardSkeletons } from '@/app/components/common/CardSkeletons';
import { EmptyState } from '@/app/components/common/EmptyState';
import { UnratedCurrencyAlert } from '@/app/components/common/UnratedCurrencyAlert';
import { Currency } from '@/domain/entities/shared/Currency';
import { Asset } from '@/domain/entities/assets/Asset';
import { Add, FileDownload } from '@mui/icons-material';
import { Box, Button, Fab, Grid, Typography } from '@mui/material';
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
      <Box sx={{ p: 3, pb: 10 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
          <Box>
            <Typography variant="h4" component="h1" gutterBottom>
              Assets
            </Typography>
            <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  Total Value
                </Typography>
                <Typography variant="h6">
                  {UIUtils.formatCurrency(portfolioMetrics.totalValue, portfolioMetrics.currency)}
                </Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  Total Invested
                </Typography>
                <Typography variant="h6">
                  {UIUtils.formatCurrency(
                    portfolioMetrics.totalInvested,
                    portfolioMetrics.currency
                  )}
                </Typography>
              </Box>
              <Box>
                <Typography variant="body2" color="text.secondary">
                  Total P&L
                </Typography>
                <Typography
                  variant="h6"
                  color={portfolioMetrics.totalProfitLoss >= 0 ? 'success.main' : 'error.main'}
                >
                  {UIUtils.formatCurrency(
                    portfolioMetrics.totalProfitLoss,
                    portfolioMetrics.currency
                  )}{' '}
                  ({UIUtils.formatPercentage(portfolioMetrics.totalProfitLossPercentage)})
                </Typography>
              </Box>
            </Box>
          </Box>
          <Button
            variant="outlined"
            startIcon={<FileDownload />}
            onClick={() => setShowExportDialog(true)}
            sx={{ alignSelf: 'flex-start' }}
          >
            Export for Analysis
          </Button>
        </Box>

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

        <Fab
          color="primary"
          aria-label="add asset"
          onClick={() => setShowAddAsset(true)}
          sx={{
            position: 'fixed',
            bottom: 80,
            right: 16,
          }}
        >
          <Add />
        </Fab>
      </Box>
    </>
  );
}
