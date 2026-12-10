import { EmptyState } from '@/ui/EmptyState';
import { PageShell } from '@/ui/PageShell';
import { Stat, StatRow } from '@/ui/StatRow';
import { RecordTable } from '@/ui/RecordTable';
import { InvestmentView } from './InvestmentView';
import { ScheduleRowView } from '@/ui/ScheduleRowView';
import { UIUtils } from '@/ui/UIUtils';
import { Asset } from './Asset';
import { Investment, summariseTransactions } from './Investment';
import { SIP } from './SIP';
import { VALUE_MODEL_LABELS } from './ValueModel';
import { formatFrequency } from '@/shared/Frequency';
import { Delete, Edit, Schedule } from '@mui/icons-material';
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
  Typography,
} from '@mui/material';
import { ReactNode } from 'react';

export type AssetDetailTab = 'transactions' | 'sips';

export interface AssetDetailPageProps {
  asset: Asset | undefined;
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
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="body1" fontWeight={600} component="div">
        {children}
      </Typography>
    </Box>
  );
}

export function AssetDetailPage(props: AssetDetailPageProps) {
  const { asset } = props;
  const parent = { label: 'Assets', onClick: props.onBack };

  if (props.isLoading) {
    return (
      <PageShell title="" parent={parent}>
        <Skeleton variant="rounded" height={420} sx={{ borderRadius: 3 }} />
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
  const gain = asset.getProfitLoss();
  const returnPercent = asset.getReturnPercent();
  const irr = asset.getIRR();
  const holdings = asset.getCurrentHoldings();
  const maturityProgress = asset.getMaturityProgress(new Date());
  const priceDate = asset.getMarketValueDate();
  const returnSince = asset.getReturnSince();
  const value = asset.getValue();

  const stats: Stat[] = [
    { label: 'Value', value: UIUtils.formatValue(value, currency) },
    { label: 'Invested', value: UIUtils.formatValue(asset.getTotalInvestedAmount(), currency) },
    {
      // Under a year old, the IRR is this same plain return, so it isn't shown as a yearly rate.
      label: returnSince ? `Gain since ${UIUtils.formatDate(returnSince)}` : 'Gain',
      color: !gain ? undefined : gain > 0 ? 'success.main' : 'error.main',
      value:
        gain === undefined
          ? '—'
          : `${UIUtils.formatValue(gain, currency)}${returnPercent === undefined ? '' : ` (${UIUtils.formatPercentage(returnPercent)})`}`,
    },
  ];
  if (!returnSince)
    stats.push({
      label: 'IRR',
      value: irr === undefined ? '—' : `${UIUtils.formatPercentage(irr)} a year`,
    });
  const received = asset.getTotalReceivedAmount();
  if (received > 0)
    stats.splice(2, 0, { label: 'Received', value: UIUtils.formatValue(received, currency) });
  const realised = asset.getRealisedGain();
  if (realised && Math.round(realised) !== 0)
    stats.push({
      label: 'Realised gain',
      color: realised > 0 ? 'success.main' : 'error.main',
      value: UIUtils.formatValue(realised, currency),
    });
  if (holdings !== undefined) stats.push({ label: 'Units held', value: holdings.toLocaleString() });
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
          <Chip size="small" label={asset.category} />
          {/* A guessed class is a migration default: amber until the user saves one. */}
          <Chip
            size="small"
            variant="outlined"
            color={asset.isAssetClassGuessed() ? 'warning' : 'default'}
            label={
              asset.isAssetClassGuessed()
                ? `${asset.assetClass}? Edit to confirm`
                : asset.assetClass
            }
          />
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
          <Button variant="outlined" color="error" startIcon={<Delete />} onClick={props.onDelete}>
            Delete
          </Button>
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
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2, maxWidth: '75ch' }}>
                {asset.description}
              </Typography>
            )}
            <Grid container spacing={3}>
              {asset.isin !== undefined && (
                <Grid size={{ xs: 6, md: 3 }}>
                  <Fact label="ISIN">{asset.isin}</Fact>
                </Grid>
              )}
              {asset.interestRate !== undefined && (
                <Grid size={{ xs: 6, md: 3 }}>
                  <Fact label="Interest rate">{asset.interestRate}% a year</Fact>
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
                        sx={{ height: 6, borderRadius: 3 }}
                      />
                      <Typography variant="caption" color="text.secondary">
                        {maturityProgress.toFixed(0)}% of the term has passed
                      </Typography>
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

      <Card>
        <Tabs
          value={props.tab}
          onChange={(_, tab: AssetDetailTab) => props.onTabChange(tab)}
          sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }}
        >
          <Tab value="transactions" label={`Transactions (${transactions.length})`} />
          <Tab value="sips" label={`SIPs (${sips.length})`} />
        </Tabs>

        <CardContent>
          {props.tab === 'transactions' &&
            (transactions.length === 0 ? (
              <EmptyState
                title="No transactions yet"
                actionLabel="Add transaction"
                onAction={props.onAddInvestment}
              >
                Record a buy, sell or gift received to track what this holding cost and what it
                returns.
              </EmptyState>
            ) : (
              <>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  {[
                    summary.buys > 0 &&
                      `${summary.buys} ${summary.buys === 1 ? 'buy' : 'buys'} for ${UIUtils.formatCurrency(summary.bought, currency)}`,
                    summary.sells > 0 &&
                      `${summary.sells} ${summary.sells === 1 ? 'sell' : 'sells'} for ${UIUtils.formatCurrency(summary.sold, currency)}`,
                    summary.receipts > 0 &&
                      `${UIUtils.formatCurrency(summary.received, currency)} received as gift or inheritance`,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  .
                </Typography>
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
        </CardContent>
      </Card>
    </PageShell>
  );
}
