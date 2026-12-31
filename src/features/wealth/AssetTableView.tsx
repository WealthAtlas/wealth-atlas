import { Text } from '@/ui/Text';
import { InsightChip } from '@/ui/InsightChip';
import { ReturnText } from '@/ui/ReturnText';
import { gainColor } from '@/ui/gainColor';
import { formatShare } from '@/shared/NumberFormat';
import { UIUtils } from '@/ui/UIUtils';
import { Asset, PrimaryFigures } from './Asset';
import { VALUE_MODEL_LABELS } from './ValueModel';
import { Currency } from '@/shared/Currency';
import { IInsight } from '@/shared/Insight';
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
  /** The asset class or account the group shares; empty for an ungrouped list, which has no heading. */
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
  /** What Claude found on a row's asset, the most useful first. */
  insightsOf: (asset: Asset) => IInsight[];
  /** The ids Claude is being asked about now. */
  asking: ReadonlySet<number>;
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

function money(amount: number | undefined, currency: Currency) {
  return amount === undefined ? '—' : UIUtils.formatValue(amount, currency);
}

function Gain({ figures, currency }: { figures: PrimaryFigures | undefined; currency: Currency }) {
  const gain = figures?.profitLoss;
  const percent = figures?.returnPercent;
  return (
    <>
      <Text color={gainColor(gain)}>{money(gain, currency)}</Text>
      {percent !== undefined && <ReturnText variant="caption" value={percent} />}
    </>
  );
}

function shareText(base: number | undefined, totalValue: number) {
  return base === undefined || totalValue <= 0 ? '—' : formatShare((base / totalValue) * 100);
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
    <Text kind="hint" display="block">
      {UIUtils.formatValue(base, baseCurrency)}
    </Text>
  );
}

/** Each verdict with its reason. The last ones stay while Claude looks again. */
function InsightLines({ insights, asking }: { insights: IInsight[]; asking: boolean }) {
  return (
    <Stack spacing={0.5} sx={{ mt: 0.5 }}>
      {insights.map(insight => (
        <Box
          key={insight.id}
          sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 1 }}
        >
          <InsightChip insight={insight} />
          <Text kind="hint">{insight.summary}</Text>
        </Box>
      ))}
      {asking && <Text kind="hint">Claude is looking at it…</Text>}
    </Stack>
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
    <Text
      kind="hint"
      component="span"
      display={inline ? 'inline' : 'block'}
      color={asset.isValueStale(new Date()) ? 'warning.main' : 'text.secondary'}
    >
      as of {UIUtils.formatDate(valuedOn)}
    </Text>
  );
}

/**
 * Holdings, grouped or in one list. Value is in the asset's own currency, with a foreign row's value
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
  insightsOf,
  asking,
  sort,
  onSort,
  onOpen,
}: AssetTableViewProps) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const hasLines = (asset: Asset) => asking.has(asset.id!) || insightsOf(asset).length > 0;

  if (!isDesktop) {
    return (
      <Stack spacing={3}>
        {groups.map(group => (
          <Box key={group.name}>
            {group.name && <GroupHeading group={group} baseCurrency={baseCurrency} />}
            <Card>
              {group.assets.map((asset, index) => (
                <CardActionArea
                  key={asset.id}
                  onClick={() => onOpen(asset.id!)}
                  sx={{
                    px: 2,
                    py: 2,
                    borderRadius: 0,
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 2,
                    borderTop: index === 0 ? 0 : 1,
                    borderColor: 'divider',
                  }}
                >
                  <Box sx={{ minWidth: 0 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
                      <Text fontWeight={600} noWrap>
                        {asset.name}
                      </Text>
                      <StatusChip asset={asset} />
                    </Box>
                    <Text kind="hint">
                      {shareText(toBase(asset), totalValue)} of total ·{' '}
                      {asset.getMarketValueDate() ? (
                        <ValueAge asset={asset} inline />
                      ) : (
                        VALUE_MODEL_LABELS[asset.valueModel]
                      )}
                    </Text>
                    {hasLines(asset) && (
                      <InsightLines insights={insightsOf(asset)} asking={asking.has(asset.id!)} />
                    )}
                  </Box>
                  <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                    <Text fontWeight={600}>{money(asset.getValue(), asset.currency)}</Text>
                    <BaseValue asset={asset} baseCurrency={baseCurrency} base={toBase(asset)} />
                    <ReturnText variant="caption" value={primary(asset)?.returnPercent} />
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
                {group.name && (
                  <TableRow sx={{ bgcolor: 'action.hover' }}>
                    <TableCell colSpan={COLUMNS.length} sx={{ py: 1 }}>
                      <GroupHeading group={group} baseCurrency={baseCurrency} />
                    </TableCell>
                  </TableRow>
                )}
                {group.assets.map(asset => (
                  <Fragment key={asset.id}>
                    <TableRow
                      hover
                      onClick={() => onOpen(asset.id!)}
                      sx={{
                        cursor: 'pointer',
                        ...(hasLines(asset) && { '& > td': { borderBottom: 0, pb: 0 } }),
                      }}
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
                        <Text kind="hint" display="block">
                          {VALUE_MODEL_LABELS[asset.valueModel]}
                          {asset.currency !== baseCurrency && ` · ${asset.currency}`}
                        </Text>
                      </TableCell>
                      <TableCell align="right">
                        <Text fontWeight={600}>{money(asset.getValue(), asset.currency)}</Text>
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
                          <Text kind="hint">under a year</Text>
                        ) : (
                          <ReturnText value={primary(asset)?.irr} />
                        )}
                      </TableCell>
                    </TableRow>
                    {hasLines(asset) && (
                      <TableRow onClick={() => onOpen(asset.id!)} sx={{ cursor: 'pointer' }}>
                        <TableCell colSpan={COLUMNS.length} sx={{ pt: 0 }}>
                          <InsightLines
                            insights={insightsOf(asset)}
                            asking={asking.has(asset.id!)}
                          />
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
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
      <Text kind="subtitle" component="h2">
        {group.name}{' '}
        <Text kind="hint" component="span">
          {group.assets.length}
        </Text>
      </Text>
      <Text kind="subtitle">{UIUtils.formatCompact(group.totalValue, baseCurrency)}</Text>
    </Box>
  );
}
