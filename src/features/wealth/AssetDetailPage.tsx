import { DeleteMenu } from '@/ui/DeleteMenu';
import { Text } from '@/ui/Text';
import { gainColor } from '@/ui/gainColor';
import { formatRate, formatReturn, formatShare, formatUnits } from '@/shared/NumberFormat';
import { YearEndValuesView } from './YearEndValuesView';
import { InsightCard } from '@/ui/InsightCard';
import { IInsight } from '@/shared/Insight';
import { EmptyState } from '@/ui/EmptyState';
import { PageShell } from '@/ui/PageShell';
import { Stat, StatRow } from '@/ui/StatRow';
import { RecordTable } from '@/ui/RecordTable';
import { InvestmentView } from './InvestmentView';
import { ScheduleRowView } from '@/ui/ScheduleRowView';
import { UIUtils } from '@/ui/UIUtils';
import { Asset, PrimaryFigures } from './Asset';
import { Currency } from '@/shared/Currency';
import { Investment, summariseTransactions } from './Investment';
import { InvestedValueChart, MonthlyInvestmentChart } from './InvestmentCharts';
import {
  AssetHistory,
  averageMonthlyInvestment,
  MonthlyInvestmentData,
} from './InvestmentTimeline';
import { SIP } from './SIP';
import { VALUE_MODEL_LABELS } from './ValueModel';
import { formatFrequency } from '@/shared/Frequency';
import { Edit, Schedule } from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Grid,
  LinearProgress,
  Skeleton,
  Stack,
  Tab,
  Tabs,
  useMediaQuery,
} from '@mui/material';
import { Theme } from '@mui/material/styles';
import { ReactNode, useEffect, useRef } from 'react';

export type AssetDetailTab = 'transactions' | 'sips' | 'yearEnds';

export interface AssetDetailPageProps {
  asset: Asset | undefined;
  /** The asset's cost, gain and IRR in the primary currency; undefined with no rate. */
  primary: PrimaryFigures | undefined;
  primaryCurrency: Currency;
  history: AssetHistory | undefined;
  /** What Claude found on this asset, newest first. */
  insights: IInsight[];
  /** Whether Claude can be asked about it: by its ISIN, while it is held. */
  checkable: 'yes' | 'needs-isin' | 'no';
  isAsking: boolean;
  /** Why the last check failed. */
  checkFailure: string | undefined;
  onAskClaude: () => void;
  isLoading: boolean;
  tab: AssetDetailTab;
  onTabChange: (tab: AssetDetailTab) => void;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onAddInvestment: () => void;
  onEditInvestment: (investment: Investment) => void;
  onDeleteInvestment: (id: number) => void;
  onAddSIP: () => void;
  onEditSIP: (sip: SIP) => void;
  onDeleteSIP: (id: number) => void;
  onEditYearEnds: () => void;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box>
      <Text kind="muted">{label}</Text>
      <Text fontWeight={600} component="div">
        {children}
      </Text>
    </Box>
  );
}

/** Every month on record. A phone scrolls through them, from the newest, rather than squeeze them. */
function MonthlyHistory({
  months,
  currency,
}: {
  months: MonthlyInvestmentData[];
  currency: Currency;
}) {
  const isPhone = useMediaQuery<Theme>(theme => theme.breakpoints.down('sm'));
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    // An old lump sum's bar is far from the newest month: open on it, not on empty months.
    const lastActive = months.map(month => month.amount !== 0).lastIndexOf(true);
    const bar = (box.scrollWidth * Math.max(lastActive, 0)) / months.length;
    const newest = box.scrollWidth - box.clientWidth;
    box.scrollLeft = bar < newest ? bar - box.clientWidth / 2 : newest;
  }, [months, isPhone]);
  const chart = (
    <MonthlyInvestmentChart
      months={months}
      average={averageMonthlyInvestment(months)}
      currency={currency}
      axisSide={isPhone ? 'right' : 'left'}
    />
  );
  if (!isPhone) return chart;
  return (
    <Box
      ref={scroller}
      tabIndex={0}
      role="region"
      aria-label="Monthly investment chart"
      sx={{ overflowX: 'auto' }}
    >
      <Box sx={{ minWidth: months.length * 24 }}>{chart}</Box>
    </Box>
  );
}

function ChartCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Grid size={{ xs: 12, lg: 'grow' }}>
      <Card sx={{ height: '100%' }}>
        <CardContent>
          <Text kind="title" component="h2" sx={{ mb: 2 }}>
            {title}
          </Text>
          {children}
        </CardContent>
      </Card>
    </Grid>
  );
}

/** The topic of the insights that the button asks for. */
const CHECK = 'check';

function AskClaude(props: {
  again: boolean;
  needsIsin: boolean;
  isAsking: boolean;
  failure: string | undefined;
  onAsk: () => void;
}) {
  return (
    <Stack spacing={1} alignItems="flex-start">
      {props.failure && <Alert severity="warning">The last check failed: {props.failure}</Alert>}
      <Button
        variant="outlined"
        size="small"
        onClick={props.onAsk}
        disabled={props.needsIsin || props.isAsking}
      >
        {props.isAsking
          ? 'Asking Claude, a minute or two…'
          : props.again
            ? 'Ask again'
            : 'Ask Claude'}
      </Button>
      {props.needsIsin && (
        <Text kind="hint">Add its ISIN first: a name alone can match the wrong fund.</Text>
      )}
    </Stack>
  );
}

export function AssetDetailPage(props: AssetDetailPageProps) {
  const { asset, history } = props;
  // The runner is on this computer, so a phone or tablet has nothing to ask.
  const isComputer = useMediaQuery('(pointer: fine)');
  const askClaude = isComputer && props.checkable !== 'no' && (
    <AskClaude
      again={props.insights.some(insight => insight.topic === CHECK)}
      needsIsin={props.checkable === 'needs-isin'}
      isAsking={props.isAsking}
      failure={props.checkFailure}
      onAsk={props.onAskClaude}
    />
  );
  const parent = { label: 'Assets', onClick: props.onBack };

  if (props.isLoading) {
    return (
      <PageShell title="" parent={parent}>
        <Skeleton height={420} />
      </PageShell>
    );
  }

  if (!asset) {
    return (
      <PageShell title="Asset not found" parent={parent}>
        <EmptyState
          title="This asset no longer exists"
          actionLabel="Back to assets"
          onAction={props.onBack}
        >
          It may have been deleted here or on another device.
        </EmptyState>
      </PageShell>
    );
  }

  const currency = asset.currency;
  const transactions = asset.getTransactions();
  const showUnits = transactions.some(investment => (investment.quantity ?? 0) > 0);
  const sips = asset.getSIPs();
  const summary = summariseTransactions(transactions);
  // Cost, gain and IRR are in the primary currency, at each payment's year rate. With no rate
  // they stay in the asset's own currency rather than read as 0.
  const primary = props.primary;
  const figureCurrency = primary ? props.primaryCurrency : currency;
  const foreign = primary !== undefined && currency !== props.primaryCurrency;
  const gain = primary ? primary.profitLoss : asset.getProfitLoss();
  const returnPercent = primary ? primary.returnPercent : asset.getReturnPercent();
  const irr = primary ? primary.irr : asset.getIRR();
  const holdings = asset.getCurrentHoldings();
  const maturityProgress = asset.getMaturityProgress(new Date());
  const priceDate = asset.getMarketValueDate();
  const returnSince = asset.getReturnSince();
  const value = asset.getValue();

  const stats: Stat[] = [
    { label: 'Value', value: UIUtils.formatValue(value, currency) },
    ...(foreign
      ? [
          {
            label: `Value in ${props.primaryCurrency}`,
            value: UIUtils.formatValue(primary.value, props.primaryCurrency),
          },
        ]
      : []),
    {
      label: 'Invested',
      value: UIUtils.formatValue(
        primary ? primary.invested : asset.getTotalInvestedAmount(),
        figureCurrency
      ),
    },
    {
      // Under a year old, the IRR is this same plain return, so it isn't shown as a yearly rate.
      label: returnSince ? `Gain since ${UIUtils.formatDate(returnSince)}` : 'Gain',
      color: gainColor(gain),
      value: gain === undefined ? '—' : UIUtils.formatValue(gain, figureCurrency),
      sub: returnPercent === undefined ? undefined : formatReturn(returnPercent),
    },
  ];
  if (!returnSince) {
    stats.push({
      label: 'IRR',
      color: gainColor(irr),
      value: irr === undefined ? '—' : formatReturn(irr),
      sub: irr === undefined ? undefined : 'a year',
    });
    // How the holding did in its own market, before currency movement.
    if (foreign) {
      const own = asset.getIRR();
      stats.push({
        label: `IRR in ${currency}`,
        color: gainColor(own),
        value: own === undefined ? '—' : formatReturn(own),
        sub: own === undefined ? undefined : 'a year',
      });
    }
  }
  const received = primary ? primary.received : asset.getTotalReceivedAmount();
  if (received > 0)
    stats.splice(stats.findIndex(stat => stat.label === 'Invested') + 1, 0, {
      label: 'Received',
      value: UIUtils.formatValue(received, figureCurrency),
    });
  const dividends = primary ? primary.dividends : asset.getDividends();
  if (dividends > 0)
    stats.push({
      label: 'Dividends received',
      value: UIUtils.formatValue(dividends, figureCurrency),
    });
  const realised = primary ? primary.realised : asset.getRealisedGain();
  if (realised && Math.round(realised) !== 0)
    stats.push({
      label: 'Realised gain',
      color: gainColor(realised),
      value: UIUtils.formatValue(realised, figureCurrency),
    });
  if (holdings !== undefined) stats.push({ label: 'Units held', value: formatUnits(holdings) });
  const averageCost = asset.getAverageCost();
  if (averageCost !== undefined)
    stats.push({ label: 'Average cost', value: UIUtils.formatCurrency(averageCost, currency) });
  if (holdings && value !== undefined)
    stats.push({
      label: 'Price per unit',
      value: UIUtils.formatCurrency(value / holdings, currency),
    });

  const hasFacts =
    Boolean(asset.description) ||
    asset.isin !== undefined ||
    asset.interestRate !== undefined ||
    asset.maturityDate ||
    priceDate;

  return (
    <PageShell
      title={asset.name}
      parent={parent}
      subtitle={
        <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: 'wrap', rowGap: 1 }}>
          <Chip size="small" label={asset.assetClass} />
          {asset.excludeFromAllocation && (
            <Chip size="small" variant="outlined" label="Not in allocation" />
          )}
          {asset.account && <Chip size="small" variant="outlined" label={asset.account} />}
          <Chip size="small" variant="outlined" label={VALUE_MODEL_LABELS[asset.valueModel]} />
          <Chip size="small" variant="outlined" label={currency} />
        </Stack>
      }
      actions={
        <>
          <Button variant="outlined" startIcon={<Edit />} onClick={props.onEdit}>
            Edit
          </Button>
          <DeleteMenu onDelete={props.onDelete} />
        </>
      }
      primaryAction={
        props.tab === 'transactions'
          ? { label: 'Add transaction', onClick: props.onAddInvestment }
          : { label: 'Add SIP', onClick: props.onAddSIP }
      }
    >
      <StatRow stats={stats} />

      {asset.isValuedAsOneUnit() && (
        <Alert severity="warning" sx={{ mb: 3 }}>
          The price script&apos;s value is counted as one unit, because no transaction records
          units. If the script returns a per-unit price, add the units to your transactions.
        </Alert>
      )}

      {hasFacts && (
        <Card sx={{ mb: 3 }}>
          <CardContent>
            {asset.description && (
              <Text kind="muted" sx={{ mb: 2, maxWidth: '75ch' }}>
                {asset.description}
              </Text>
            )}
            <Grid container spacing={3}>
              {asset.isin !== undefined && (
                <Grid size={{ xs: 6, md: 3 }}>
                  <Fact label="ISIN">{asset.isin}</Fact>
                </Grid>
              )}
              {asset.interestRate !== undefined && (
                <Grid size={{ xs: 6, md: 3 }}>
                  <Fact label="Interest rate">{formatRate(asset.interestRate)} a year</Fact>
                </Grid>
              )}
              {asset.maturityDate && (
                <Grid size={{ xs: 12, md: 6 }}>
                  <Fact label="Matures">
                    {UIUtils.formatDate(asset.maturityDate)}
                    {asset.maturityAmount !== undefined &&
                      ` at ${UIUtils.formatCurrency(asset.maturityAmount, currency)}`}
                  </Fact>
                  {maturityProgress !== undefined && (
                    <Box sx={{ mt: 1 }}>
                      <LinearProgress
                        variant="determinate"
                        value={maturityProgress}
                        aria-label="Time to maturity elapsed"
                      />
                      <Text kind="hint">
                        {formatShare(maturityProgress)} of the term has passed
                      </Text>
                    </Box>
                  )}
                </Grid>
              )}
              {priceDate && (
                <Grid size={{ xs: 6, md: 3 }}>
                  <Fact label="Value as of">
                    {asset.isValueStale(new Date()) ? (
                      <Box component="span" sx={{ color: 'warning.main' }}>
                        {UIUtils.formatDate(priceDate)}, over 90 days old
                      </Box>
                    ) : (
                      UIUtils.formatDate(priceDate)
                    )}
                  </Fact>
                </Grid>
              )}
            </Grid>
          </CardContent>
        </Card>
      )}

      {!props.insights.some(insight => insight.topic === CHECK) && askClaude && (
        <Card sx={{ mb: 3 }}>
          <CardContent>
            <Text sx={{ mb: 2 }}>
              Claude can look on the web for what changed in the last year: manager, mandate, costs,
              results. Advice only.
            </Text>
            {askClaude}
          </CardContent>
        </Card>
      )}
      {props.insights.map(insight => (
        <InsightCard
          key={insight.id}
          insight={insight}
          action={insight.topic === CHECK && askClaude}
        />
      ))}

      {history && (
        <Grid container spacing={{ xs: 2, sm: 3, lg: 4 }} sx={{ mb: 3 }}>
          {/* One month is a single point, which draws no line. */}
          {history.timeline.length > 1 && (
            <ChartCard title="Invested vs value">
              <InvestedValueChart
                timeline={history.timeline}
                currency={history.currency}
                hasReceived={received > 0}
              />
            </ChartCard>
          )}
          {history.months.length > 0 && (
            <ChartCard title="Monthly investment">
              <MonthlyHistory months={history.months} currency={history.currency} />
            </ChartCard>
          )}
        </Grid>
      )}

      <Card>
        <Tabs
          value={props.tab}
          onChange={(_, tab: AssetDetailTab) => props.onTabChange(tab)}
          sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }}
        >
          <Tab value="transactions" label={`Transactions (${transactions.length})`} />
          <Tab value="sips" label={`SIPs (${sips.length})`} />
          {asset.tracksYearEnds() && <Tab value="yearEnds" label="Year-end values" />}
        </Tabs>

        <CardContent>
          {props.tab === 'transactions' &&
            (transactions.length === 0 ? (
              <EmptyState
                title="No transactions yet"
                actionLabel="Add transaction"
                onAction={props.onAddInvestment}
              >
                Record a buy, sell, dividend or gift received to track what this holding cost and
                what it returns.
              </EmptyState>
            ) : (
              <>
                <Text kind="muted" sx={{ mb: 2 }}>
                  {[
                    summary.buys > 0 &&
                      `${summary.buys} ${summary.buys === 1 ? 'buy' : 'buys'} for ${UIUtils.formatCurrency(summary.bought, currency)}`,
                    summary.sells > 0 &&
                      `${summary.sells} ${summary.sells === 1 ? 'sell' : 'sells'} for ${UIUtils.formatCurrency(summary.sold, currency)}`,
                    summary.dividends > 0 &&
                      `${summary.dividends} ${summary.dividends === 1 ? 'dividend' : 'dividends'} of ${UIUtils.formatCurrency(summary.dividendTotal, currency)}`,
                    summary.receipts > 0 &&
                      `${UIUtils.formatCurrency(summary.received, currency)} received as gift or inheritance`,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  .
                </Text>
                <RecordTable
                  columns={[
                    { label: 'Date' },
                    { label: 'Type' },
                    ...(showUnits
                      ? [
                          { label: 'Units', align: 'right' as const },
                          { label: 'Unit price', align: 'right' as const },
                        ]
                      : []),
                    { label: 'Amount', align: 'right' },
                    { label: 'Actions', align: 'right' },
                  ]}
                >
                  {transactions.map(investment => (
                    <InvestmentView
                      key={investment.id}
                      investment={investment}
                      currency={currency}
                      showUnits={showUnits}
                      onEdit={() => props.onEditInvestment(investment)}
                      onDelete={() => props.onDeleteInvestment(investment.id!)}
                    />
                  ))}
                </RecordTable>
              </>
            ))}

          {props.tab === 'sips' &&
            (sips.length === 0 ? (
              <EmptyState title="No SIPs yet" actionLabel="Add SIP" onAction={props.onAddSIP}>
                A SIP records each instalment as a transaction on its due date, so you enter the
                schedule once.
              </EmptyState>
            ) : (
              <RecordTable
                columns={[
                  { label: 'SIP' },
                  { label: 'Schedule' },
                  { label: 'Amount', align: 'right' },
                  { label: 'Status' },
                  { label: 'Actions', align: 'center' },
                ]}
              >
                {sips.map(sip => (
                  <ScheduleRowView
                    key={sip.id}
                    noun="SIP"
                    icon={<Schedule fontSize="small" color="primary" />}
                    title={`${formatFrequency(sip.frequency)} SIP`}
                    schedule={sip}
                    amount={sip.price}
                    currency={currency}
                    onEdit={() => props.onEditSIP(sip)}
                    onDelete={() => props.onDeleteSIP(sip.id!)}
                  />
                ))}
              </RecordTable>
            ))}

          {props.tab === 'yearEnds' && asset.tracksYearEnds() && (
            <YearEndValuesView asset={asset} onEdit={props.onEditYearEnds} />
          )}
        </CardContent>
      </Card>
    </PageShell>
  );
}
