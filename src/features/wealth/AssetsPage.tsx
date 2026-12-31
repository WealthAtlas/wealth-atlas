import { gainColor } from '@/ui/gainColor';
import { formatReturn } from '@/shared/NumberFormat';
import { EmptyState } from '@/ui/EmptyState';
import { PageShell } from '@/ui/PageShell';
import { StatRow } from '@/ui/StatRow';
import { UnratedCurrencyAlert } from '@/ui/UnratedCurrencyAlert';
import { AssetGroup, AssetSort, AssetSortKey, AssetTableView } from './AssetTableView';
import { AssetPortfolioTotals } from './AssetService';
import { Asset, PrimaryFigures } from './Asset';
import { IInsight } from '@/shared/Insight';
import { PossibleDuplicate } from './AssetDuplicates';
import { Search } from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Chip,
  FormControlLabel,
  InputAdornment,
  Skeleton,
  Stack,
  Switch,
  ToggleButton,
  useMediaQuery,
  ToggleButtonGroup,
} from '@mui/material';
import { TextInput } from '@/ui/TextInput';
import { UIUtils } from '@/ui/UIUtils';

export type AssetGrouping = 'none' | 'assetClass' | 'account';

export interface AssetsPageProps {
  isLoading: boolean;
  /** Whether any asset exists, before the search and asset class filter. */
  hasAssets: boolean;
  groups: AssetGroup[];
  portfolioMetrics: AssetPortfolioTotals;
  /** The classes in use, offered as filters. */
  assetClasses: string[];
  /** Empty for every class. */
  assetClass: string;
  search: string;
  sort: AssetSort;
  onAssetClassChange: (assetClass: string) => void;
  groupBy: AssetGrouping;
  /** Offered only once some asset names an account. */
  canGroupByAccount: boolean;
  onGroupByChange: (groupBy: AssetGrouping) => void;
  onSearchChange: (search: string) => void;
  onSort: (key: AssetSortKey) => void;
  /** Sold-out holdings, hidden unless `showClosed`. */
  closedCount: number;
  showClosed: boolean;
  onShowClosedChange: (show: boolean) => void;
  duplicates: PossibleDuplicate<Asset>[];
  toBase: (asset: Asset) => number | undefined;
  primary: (asset: Asset) => PrimaryFigures | undefined;
  insight: (asset: Asset) => IInsight | undefined;
  /** The ids Claude is being asked about now. */
  asking: ReadonlySet<number>;
  checkableCount: number;
  onCheckAll: () => void;
  onOpen: (id: number) => void;
  onAdd: () => void;
}

export function AssetsPage(props: AssetsPageProps) {
  const { portfolioMetrics: metrics } = props;
  // The runner is on this computer, so a phone or tablet has nothing to ask.
  const isComputer = useMediaQuery('(pointer: fine)');

  return (
    <PageShell
      title="Assets"
      actions={
        isComputer &&
        props.checkableCount > 0 && (
          <Button variant="outlined" onClick={props.onCheckAll} disabled={props.asking.size > 0}>
            {props.asking.size > 0
              ? `Asking Claude about ${props.asking.size}…`
              : `Ask Claude about ${props.checkableCount}`}
          </Button>
        )
      }
      primaryAction={{ label: 'Add asset', onClick: props.onAdd }}
    >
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
            color: gainColor(metrics.totalProfitLoss),
            value: UIUtils.formatCompact(metrics.totalProfitLoss, metrics.currency),
            sub: formatReturn(metrics.totalProfitLossPercentage),
          },
        ]}
      />

      <UnratedCurrencyAlert currencies={metrics.unratedCurrencies} subject="Assets" />

      {props.isLoading ? (
        <Skeleton height={320} />
      ) : !props.hasAssets ? (
        <EmptyState title="No assets yet" actionLabel="Add asset" onAction={props.onAdd}>
          Add a fund, stock, deposit or property to start tracking what you own.
        </EmptyState>
      ) : (
        <>
          {props.duplicates.length > 0 && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              Possibly recorded twice:{' '}
              {props.duplicates
                .map(
                  group =>
                    `${group.assets.map(asset => asset.name.trim()).join(', ')} (same ${group.by})`
                )
                .join('; ')}
            </Alert>
          )}
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            spacing={2}
            alignItems={{ md: 'center' }}
            sx={{ mb: 2 }}
          >
            <TextInput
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
              fullWidth={false}
              sx={{ minWidth: { md: 280 } }}
            />
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              {['', ...props.assetClasses].map(assetClass => (
                <Chip
                  key={assetClass || 'all'}
                  label={assetClass || 'All'}
                  color={props.assetClass === assetClass ? 'primary' : 'default'}
                  variant={props.assetClass === assetClass ? 'filled' : 'outlined'}
                  onClick={() => props.onAssetClassChange(assetClass)}
                />
              ))}
            </Box>
            <ToggleButtonGroup
              value={props.groupBy}
              exclusive
              size="small"
              aria-label="Group by"
              onChange={(_, groupBy: AssetGrouping | null) =>
                groupBy && props.onGroupByChange(groupBy)
              }
              sx={{ flexShrink: 0 }}
            >
              <ToggleButton value="none">No groups</ToggleButton>
              <ToggleButton value="assetClass">By asset class</ToggleButton>
              {props.canGroupByAccount && <ToggleButton value="account">By account</ToggleButton>}
            </ToggleButtonGroup>
            {props.closedCount > 0 && (
              <FormControlLabel
                control={
                  <Switch
                    checked={props.showClosed}
                    onChange={event => props.onShowClosedChange(event.target.checked)}
                  />
                }
                label={`Show closed (${props.closedCount})`}
              />
            )}
          </Stack>

          {props.groups.length === 0 ? (
            <EmptyState title="No matching assets">
              Nothing matches that search in this asset class.
            </EmptyState>
          ) : (
            <AssetTableView
              groups={props.groups}
              baseCurrency={metrics.currency}
              totalValue={metrics.totalValue}
              toBase={props.toBase}
              primary={props.primary}
              insight={props.insight}
              asking={props.asking}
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
