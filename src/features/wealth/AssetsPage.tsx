import { EmptyState } from '@/ui/EmptyState';
import { PageShell } from '@/ui/PageShell';
import { StatRow } from '@/ui/StatRow';
import { UnratedCurrencyAlert } from '@/ui/UnratedCurrencyAlert';
import { AssetGroup, AssetSort, AssetSortKey, AssetTableView } from './AssetTableView';
import { AssetPortfolioTotals } from './AssetService';
import { Search } from '@mui/icons-material';
import { Box, Chip, InputAdornment, Skeleton, Stack, TextField } from '@mui/material';
import { UIUtils } from '@/ui/UIUtils';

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
  onCategoryChange: (category: string) => void;
  onSearchChange: (search: string) => void;
  onSort: (key: AssetSortKey) => void;
  onOpen: (id: number) => void;
  onAdd: () => void;
}

export function AssetsPage(props: AssetsPageProps) {
  const { portfolioMetrics: metrics } = props;

  return (
    <PageShell title="Assets" primaryAction={{ label: 'Add asset', onClick: props.onAdd }}>
      <StatRow
        stats={[
          { label: 'Value', value: UIUtils.formatCompact(metrics.totalValue, metrics.currency) },
          {
            label: 'Invested',
            value: UIUtils.formatCompact(metrics.totalInvested, metrics.currency),
          },
          ...(metrics.totalReceived > 0
            ? [
                {
                  label: 'Received',
                  value: UIUtils.formatCompact(metrics.totalReceived, metrics.currency),
                },
              ]
            : []),
          {
            label: 'Gain',
            color: metrics.totalProfitLoss >= 0 ? 'success.main' : 'error.main',
            value: `${UIUtils.formatCompact(metrics.totalProfitLoss, metrics.currency)} (${UIUtils.formatPercentage(metrics.totalProfitLossPercentage)})`,
          },
        ]}
      />

      <UnratedCurrencyAlert currencies={metrics.unratedCurrencies} subject="Assets" />

      {props.isLoading ? (
        <Skeleton variant="rounded" height={320} sx={{ borderRadius: 3 }} />
      ) : !props.hasAssets ? (
        <EmptyState title="No assets yet" actionLabel="Add asset" onAction={props.onAdd}>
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
  );
}
