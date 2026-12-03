import { EmptyState } from '@/app/components/common/EmptyState';
import { PageShell } from '@/app/components/common/PageShell';
import { StatRow } from '@/app/components/common/StatRow';
import { UnratedCurrencyAlert } from '@/app/components/common/UnratedCurrencyAlert';
import {
  AssetGroup,
  AssetSort,
  AssetSortKey,
  AssetTableView,
} from '@/app/components/views/AssetTableView';
import { AssetPortfolioTotals } from '@/domain/services/AssetService';
import { FileDownload, Search } from '@mui/icons-material';
import { Box, Button, Chip, InputAdornment, Skeleton, Stack, TextField } from '@mui/material';
import { AssetFormContainer } from '../../containers/assets/AssetFormContainer';
import { UIUtils } from '../../utils/UIUtils';

export interface AssetsPageProps {
  isLoading: boolean;
  /** Whether any asset exists, before the search and category filter. */
  hasAssets: boolean;
  groups: AssetGroup[];
  portfolioMetrics: AssetPortfolioTotals;
  categories: string[];
  /** Empty for every category. */
  category: string;
  search: string;
  sort: AssetSort;
  showAddAsset: boolean;
  onCategoryChange: (category: string) => void;
  onSearchChange: (search: string) => void;
  onSort: (key: AssetSortKey) => void;
  onOpen: (id: number) => void;
  refresh: () => void;
  setShowAddAsset: (show: boolean) => void;
  setShowExportDialog: (show: boolean) => void;
}

export function AssetsPage(props: AssetsPageProps) {
  const { portfolioMetrics: metrics } = props;

  return (
    <>
      <AssetFormContainer
        assetToEdit={undefined}
        onClose={() => {
          props.setShowAddAsset(false);
          props.refresh();
        }}
        open={props.showAddAsset}
      />
      <PageShell
        title="Assets"
        actions={
          <Button
            variant="outlined"
            startIcon={<FileDownload />}
            onClick={() => props.setShowExportDialog(true)}
          >
            Export for analysis
          </Button>
        }
        primaryAction={{ label: 'Add asset', onClick: () => props.setShowAddAsset(true) }}
      >
        <StatRow
          stats={[
            { label: 'Value', value: UIUtils.formatCurrency(metrics.totalValue, metrics.currency) },
            {
              label: 'Invested',
              value: UIUtils.formatCurrency(metrics.totalInvested, metrics.currency),
            },
            {
              label: 'Gain',
              color: metrics.totalProfitLoss >= 0 ? 'success.main' : 'error.main',
              value: `${UIUtils.formatCurrency(metrics.totalProfitLoss, metrics.currency)} (${UIUtils.formatPercentage(metrics.totalProfitLossPercentage)})`,
            },
          ]}
        />

        <UnratedCurrencyAlert currencies={metrics.unratedCurrencies} subject="Assets" />

        {props.isLoading ? (
          <Skeleton variant="rounded" height={320} sx={{ borderRadius: 3 }} />
        ) : !props.hasAssets ? (
          <EmptyState
            title="No assets yet"
            actionLabel="Add asset"
            onAction={() => props.setShowAddAsset(true)}
          >
            Add a fund, stock, deposit or property to start tracking what you own.
          </EmptyState>
        ) : (
          <>
            <Stack
              direction={{ xs: 'column', md: 'row' }}
              spacing={2}
              alignItems={{ md: 'center' }}
              sx={{ mb: 2 }}
            >
              <TextField
                placeholder="Search assets"
                value={props.search}
                onChange={event => props.onSearchChange(event.target.value)}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <Search fontSize="small" />
                      </InputAdornment>
                    ),
                  },
                  htmlInput: { 'aria-label': 'Search assets' },
                }}
                sx={{ minWidth: { md: 280 } }}
              />
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                {['', ...props.categories].map(category => (
                  <Chip
                    key={category || 'all'}
                    label={category || 'All'}
                    color={props.category === category ? 'primary' : 'default'}
                    variant={props.category === category ? 'filled' : 'outlined'}
                    onClick={() => props.onCategoryChange(category)}
                  />
                ))}
              </Box>
            </Stack>

            {props.groups.length === 0 ? (
              <EmptyState title="No matching assets">
                Nothing matches that search in this category.
              </EmptyState>
            ) : (
              <AssetTableView
                groups={props.groups}
                baseCurrency={metrics.currency}
                sort={props.sort}
                onSort={props.onSort}
                onOpen={props.onOpen}
              />
            )}
          </>
        )}
      </PageShell>
    </>
  );
}
