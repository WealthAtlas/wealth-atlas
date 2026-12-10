import { UIUtils } from '@/ui/UIUtils';
import { Asset, PrimaryFigures } from './Asset';
import { VALUE_MODEL_LABELS } from './ValueModel';
import { Currency } from '@/shared/Currency';
import {
  Box,
  Card,
  CardActionArea,
  Chip,
  Link,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { Fragment } from 'react';

export type AssetSortKey = 'name' | 'value' | 'invested' | 'gain' | 'irr';

export interface AssetSort {
  key: AssetSortKey;
  direction: 'asc' | 'desc';
}

export interface AssetGroup {
  /** The category or account the group shares. */
  name: string;
  assets: Asset[];
  /** The group's value in the base currency. */
  totalValue: number;
}

export interface AssetTableViewProps {
  groups: AssetGroup[];
  baseCurrency: Currency;
  /** Every listed asset's value in the base currency, the denominator of each row's share. */
  totalValue: number;
  /** A row's value in the base currency; undefined with no value or no rate. */
  toBase: (asset: Asset) => number | undefined;
  /** A row's cost, gain and IRR in the base currency; undefined with no rate. */
  primary: (asset: Asset) => PrimaryFigures | undefined;
  sort: AssetSort;
  onSort: (key: AssetSortKey) => void;
  onOpen: (id: number) => void;
}

const COLUMNS: { key: AssetSortKey | 'share'; label: string; numeric: boolean }[] = [
  { key: 'name', label: 'Asset', numeric: false },
  { key: 'value', label: 'Value', numeric: true },
  // Not sortable: it orders exactly as Value does.
  { key: 'share', label: 'Share', numeric: true },
  { key: 'invested', label: 'Invested', numeric: true },
  { key: 'gain', label: 'Gain', numeric: true },
  { key: 'irr', label: 'IRR', numeric: true },
];

function gainColor(value: number | undefined) {
  if (!value) return 'text.secondary';
  return value > 0 ? 'success.main' : 'error.main';
}

function money(amount: number | undefined, currency: Currency) {
  return amount === undefined ? '—' : UIUtils.formatValue(amount, currency);
}

function Gain({ figures, currency }: { figures: PrimaryFigures | undefined; currency: Currency }) {
  const gain = figures?.profitLoss;
  const percent = figures?.returnPercent;
  return (
    <>
      <Typography variant="body2" color={gainColor(gain)}>
        {money(gain, currency)}
      </Typography>
      {percent !== undefined && (
        <Typography variant="caption" color="text.secondary">
          {UIUtils.formatPercentage(percent)}
        </Typography>
      )}
    </>
  );
}

function shareText(base: number | undefined, totalValue: number) {
  return base === undefined || totalValue <= 0 ? '—' : `${((base / totalValue) * 100).toFixed(1)}%`;
}

/** A foreign-currency row's value in the base currency, under its own. */
function BaseValue({
  asset,
  baseCurrency,
  base,
}: {
  asset: Asset;
  baseCurrency: Currency;
  base: number | undefined;
}) {
  if (asset.currency === baseCurrency || base === undefined) return null;
  return (
    <Typography variant="caption" color="text.secondary" display="block">
      {UIUtils.formatValue(base, baseCurrency)}
    </Typography>
  );
}

function StatusChip({ asset }: { asset: Asset }) {
  const status = asset.getStatus(new Date());
  if (status === 'active') return null;
  return (
    <Chip
      label={status === 'matured' ? 'Matured' : 'Closed'}
      size="small"
      variant="outlined"
      sx={{ ml: 1 }}
    />
  );
}

/** The date a recorded value was taken, amber once it is stale. Nothing for a computed value. */
function ValueAge({ asset, inline = false }: { asset: Asset; inline?: boolean }) {
  const valuedOn = asset.getMarketValueDate();
  if (!valuedOn) return null;
  return (
    <Typography
      component="span"
      variant="caption"
      display={inline ? 'inline' : 'block'}
      color={asset.isValueStale(new Date()) ? 'warning.main' : 'text.secondary'}
    >
      as of {UIUtils.formatDate(valuedOn)}
    </Typography>
  );
}

/**
 * Holdings grouped by category. Value is in the asset's own currency, with a foreign row's value
 * in the base currency under it. Invested, gain and IRR are in the base currency, the cost at each
 * payment's year rate, so they include currency movement; so are the share and group totals. A
 * row with no rate shows no base figure rather than 0.
 */
export function AssetTableView({
  groups,
  baseCurrency,
  totalValue,
  toBase,
  primary,
  sort,
  onSort,
  onOpen,
}: AssetTableViewProps) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));

  if (!isDesktop) {
    return (
      <Stack spacing={3}>
        {groups.map(group => (
          <Box key={group.name}>
            <GroupHeading group={group} baseCurrency={baseCurrency} />
            <Card>
              {group.assets.map((asset, index) => (
                <CardActionArea
                  key={asset.id}
                  onClick={() => onOpen(asset.id!)}
                  sx={{
                    px: 2,
                    py: 1.5,
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 2,
                    borderTop: index === 0 ? 0 : 1,
                    borderColor: 'divider',
                  }}
                >
                  <Box sx={{ minWidth: 0 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
                      <Typography variant="body2" fontWeight={600} noWrap>
                        {asset.name}
                      </Typography>
                      <StatusChip asset={asset} />
                    </Box>
                    <Typography variant="caption" color="text.secondary">
                      {shareText(toBase(asset), totalValue)} of total ·{' '}
                      {asset.getMarketValueDate() ? (
                        <ValueAge asset={asset} inline />
                      ) : (
                        VALUE_MODEL_LABELS[asset.valueModel]
                      )}
                    </Typography>
                  </Box>
                  <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                    <Typography variant="body2" fontWeight={600}>
                      {money(asset.getValue(), asset.currency)}
                    </Typography>
                    <BaseValue asset={asset} baseCurrency={baseCurrency} base={toBase(asset)} />
                    <Typography variant="caption" color={gainColor(primary(asset)?.profitLoss)}>
                      {UIUtils.formatPercentage(primary(asset)?.returnPercent)}
                    </Typography>
                  </Box>
                </CardActionArea>
              ))}
            </Card>
          </Box>
        ))}
      </Stack>
    );
  }

  return (
    <Card>
      <TableContainer>
        <Table>
          <TableHead>
            <TableRow>
              {COLUMNS.map(column => (
                <TableCell
                  key={column.key}
                  align={column.numeric ? 'right' : 'left'}
                  sortDirection={sort.key === column.key ? sort.direction : false}
                >
                  {column.key === 'share' ? (
                    column.label
                  ) : (
                    <TableSortLabel
                      active={sort.key === column.key}
                      direction={sort.key === column.key ? sort.direction : 'asc'}
                      onClick={() => onSort(column.key as AssetSortKey)}
                    >
                      {column.label}
                    </TableSortLabel>
                  )}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {groups.map(group => (
              <Fragment key={group.name}>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell colSpan={COLUMNS.length} sx={{ py: 1 }}>
                    <GroupHeading group={group} baseCurrency={baseCurrency} />
                  </TableCell>
                </TableRow>
                {group.assets.map(asset => (
                  <TableRow
                    key={asset.id}
                    hover
                    onClick={() => onOpen(asset.id!)}
                    sx={{ cursor: 'pointer' }}
                  >
                    <TableCell>
                      {/* The row is the pointer target; the link is the keyboard one. */}
                      <Link
                        component="button"
                        variant="body2"
                        underline="hover"
                        color="text.primary"
                        fontWeight={600}
                        onClick={event => {
                          event.stopPropagation();
                          onOpen(asset.id!);
                        }}
                        sx={{ textAlign: 'left' }}
                      >
                        {asset.name}
                      </Link>
                      <StatusChip asset={asset} />
                      <Typography variant="caption" color="text.secondary" display="block">
                        {VALUE_MODEL_LABELS[asset.valueModel]}
                        {asset.currency !== baseCurrency && ` · ${asset.currency}`}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2" fontWeight={600}>
                        {money(asset.getValue(), asset.currency)}
                      </Typography>
                      <BaseValue asset={asset} baseCurrency={baseCurrency} base={toBase(asset)} />
                      <ValueAge asset={asset} />
                    </TableCell>
                    <TableCell align="right">{shareText(toBase(asset), totalValue)}</TableCell>
                    <TableCell align="right">
                      {money(primary(asset)?.invested, baseCurrency)}
                    </TableCell>
                    <TableCell align="right">
                      <Gain figures={primary(asset)} currency={baseCurrency} />
                    </TableCell>
                    <TableCell align="right">
                      {asset.getReturnSince() ? (
                        // Under a year the IRR is just the gain % beside it, not a yearly rate.
                        <Typography variant="caption" color="text.secondary">
                          under a year
                        </Typography>
                      ) : (
                        <Typography variant="body2" color={gainColor(primary(asset)?.irr)}>
                          {primary(asset)?.irr === undefined
                            ? '—'
                            : UIUtils.formatPercentage(primary(asset)?.irr)}
                        </Typography>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </Fragment>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Card>
  );
}

function GroupHeading({ group, baseCurrency }: { group: AssetGroup; baseCurrency: Currency }) {
  return (
    <Box
      sx={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        mb: { xs: 1, md: 0 },
      }}
    >
      <Typography variant="subtitle2" component="h2">
        {group.name}{' '}
        <Typography component="span" variant="caption" color="text.secondary">
          {group.assets.length}
        </Typography>
      </Typography>
      <Typography variant="subtitle2">
        {UIUtils.formatCompact(group.totalValue, baseCurrency)}
      </Typography>
    </Box>
  );
}
