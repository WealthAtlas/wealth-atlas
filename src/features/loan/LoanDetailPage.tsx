import { DeleteMenu } from '@/ui/DeleteMenu';
import { Text } from '@/ui/Text';
import { formatShare } from '@/shared/NumberFormat';
import { EmptyState } from '@/ui/EmptyState';
import { PageShell } from '@/ui/PageShell';
import { StatRow } from '@/ui/StatRow';
import { RecordTable } from '@/ui/RecordTable';
import { LoanRate, LoanStatusChip, NextPayment } from './LoanTableView';
import { PaymentView } from './PaymentView';
import { ScheduleRowView } from '@/ui/ScheduleRowView';
import { UIUtils } from '@/ui/UIUtils';
import { ClaudeSection } from '@/ui/ClaudeSection';
import { IInsight } from '@/shared/Insight';
import { EMI } from './EMI';
import { Loan } from './Loan';
import { Payment } from './Payment';
import { utcToday } from '@/shared/DateUtils';
import { formatFrequency } from '@/shared/Frequency';
import { Edit, EventRepeat } from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  LinearProgress,
  Skeleton,
  Stack,
  Tab,
  TableCell,
  TableRow,
  Tabs,
} from '@mui/material';

export type LoanDetailTab = 'payments' | 'emis' | 'schedule';

export interface LoanDetailPageProps {
  loan: Loan | undefined;
  insights: IInsight[];
  /** Whether Claude can be asked about it: while it is owed, and once its EMIs give a rate. */
  checkable: 'yes' | 'needs-rate' | 'no';
  isAsking: boolean;
  checkFailure: string | undefined;
  onAskClaude: () => void;
  isLoading: boolean;
  tab: LoanDetailTab;
  onTabChange: (tab: LoanDetailTab) => void;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onAddPayment: () => void;
  onEditPayment: (payment: Payment) => void;
  onDeletePayment: (id: number) => void;
  onAddEMI: () => void;
  onEditEMI: (emi: EMI) => void;
  onDeleteEMI: (id: number) => void;
}

export function LoanDetailPage(props: LoanDetailPageProps) {
  const { loan } = props;
  const parent = { label: 'Loans', onClick: props.onBack };

  if (props.isLoading) {
    return (
      <PageShell title="" parent={parent}>
        <Skeleton height={420} />
      </PageShell>
    );
  }

  if (!loan) {
    return (
      <PageShell title="Loan not found" parent={parent}>
        <EmptyState
          title="This loan no longer exists"
          actionLabel="Back to loans"
          onAction={props.onBack}
        >
          It may have been deleted here or on another device.
        </EmptyState>
      </PageShell>
    );
  }

  const currency = loan.currency;
  const money = (amount: number) => UIUtils.formatCurrency(amount, currency);
  const outstanding = loan.getOutstandingPrincipal();
  const repaidShare =
    loan.principalAmount > 0
      ? Math.min(100, Math.max(0, (1 - outstanding / loan.principalAmount) * 100))
      : 0;
  const payments = [...loan.payments].sort((a, b) => b.date.getTime() - a.date.getTime());
  const schedule = loan.getAmortisation();
  const today = utcToday();

  return (
    <PageShell
      title={loan.name}
      parent={parent}
      subtitle={
        <Stack direction="row" spacing={1} sx={{ mt: 1 }} alignItems="center">
          <LoanStatusChip loan={loan} />
          <Chip size="small" variant="outlined" label={currency} />
          <Text kind="muted">
            {money(loan.principalAmount)} borrowed on {UIUtils.formatDate(loan.startDate)}
          </Text>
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
        props.tab === 'payments'
          ? { label: 'Add payment', onClick: props.onAddPayment }
          : props.tab === 'emis'
            ? { label: 'Add EMI', onClick: props.onAddEMI }
            : undefined
      }
    >
      <StatRow
        stats={[
          { label: 'Outstanding principal', value: money(outstanding) },
          { label: 'Remaining repayments', value: money(loan.getOutstandingAmount()) },
          { label: 'Paid so far', value: money(loan.getPaidAmount()) },
          { label: 'Rate a year', value: <LoanRate loan={loan} /> },
          {
            label: 'Total interest',
            color: 'warning.main',
            value: loan.hasTotalInterest() ? money(loan.getInterestAmount()) : '—',
          },
        ]}
      />

      {loan.needsStatement() && (
        <Alert
          severity="warning"
          sx={{ mb: 3 }}
          action={
            <Button color="inherit" size="small" onClick={props.onEdit}>
              Add statement
            </Button>
          }
        >
          {loan.statementDate
            ? 'The EMI changed or ended after your last statement, so these figures may be off. Add the latest one.'
            : 'After a prepayment or a new EMI, what you owe and the rate here can be far off. Add the figures from your latest statement.'}
        </Alert>
      )}

      <Card sx={{ mb: 3 }}>
        <CardContent sx={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <Box sx={{ flex: '1 1 320px' }}>
            <Text kind="muted" gutterBottom>
              {formatShare(repaidShare)} of the principal repaid
            </Text>
            <LinearProgress
              variant="determinate"
              value={repaidShare}
              color="success"
              aria-label="Principal repaid"
            />
            {loan.statementDate && (
              <Text kind="hint" display="block" sx={{ mt: 1 }}>
                Worked out from the statement of {UIUtils.formatDate(loan.statementDate)}.
                {loan.hasTotalInterest() &&
                  schedule.length > 0 &&
                  ` Repaid by ${UIUtils.formatDate(schedule[schedule.length - 1].date)} at this EMI.`}
              </Text>
            )}
            {loan.description && (
              <Text kind="muted" sx={{ mt: 2, maxWidth: '75ch' }}>
                {loan.description}
              </Text>
            )}
          </Box>
          <Box>
            <Text kind="muted">Next payment</Text>
            <NextPayment loan={loan} />
          </Box>
        </CardContent>
      </Card>

      <ClaudeSection
        insights={props.insights}
        intro="Claude can look up what lenders ask today for a loan like this. It gets the name, currency and years left, never amounts. Advice only."
        ask={
          props.checkable === 'no'
            ? undefined
            : {
                isAsking: props.isAsking,
                failure: props.checkFailure,
                needs:
                  props.checkable === 'needs-rate'
                    ? 'Add its EMIs or a statement first: without them its rate is unknown.'
                    : undefined,
                onAsk: props.onAskClaude,
              }
        }
      />

      <Card>
        <Tabs
          value={props.tab}
          onChange={(_, tab: LoanDetailTab) => props.onTabChange(tab)}
          variant="scrollable"
          sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }}
        >
          <Tab value="payments" label={`Payments (${payments.length})`} />
          <Tab value="emis" label={`EMIs (${loan.emis.length})`} />
          <Tab value="schedule" label="Schedule" />
        </Tabs>

        <CardContent>
          {props.tab === 'payments' &&
            (payments.length === 0 ? (
              <EmptyState
                title="No payments yet"
                actionLabel="Add payment"
                onAction={props.onAddPayment}
              >
                EMI instalments are recorded here on their due dates. Add one for a prepayment or
                anything paid outside the schedule.
              </EmptyState>
            ) : (
              <RecordTable
                columns={[
                  { label: 'Date' },
                  { label: 'Description' },
                  { label: 'Source' },
                  { label: 'Amount', align: 'right' },
                  { label: 'Actions', align: 'right' },
                ]}
              >
                {payments.map(payment => (
                  <PaymentView
                    key={payment.id}
                    payment={payment}
                    currency={currency}
                    onEdit={() => props.onEditPayment(payment)}
                    onDelete={() => props.onDeletePayment(payment.id!)}
                  />
                ))}
              </RecordTable>
            ))}

          {props.tab === 'emis' &&
            (loan.emis.length === 0 ? (
              <EmptyState title="No EMIs yet" actionLabel="Add EMI" onAction={props.onAddEMI}>
                Add the repayment schedule to see the loan&apos;s rate, its cost and what is left to
                pay.
              </EmptyState>
            ) : (
              <RecordTable
                columns={[
                  { label: 'EMI' },
                  { label: 'Schedule' },
                  { label: 'Amount', align: 'right' },
                  { label: 'Status' },
                  { label: 'Actions', align: 'center' },
                ]}
              >
                {loan.emis.map(emi => (
                  <ScheduleRowView
                    key={emi.id}
                    noun="EMI"
                    icon={<EventRepeat fontSize="small" color="primary" />}
                    title={`${formatFrequency(emi.frequency)} EMI`}
                    schedule={emi}
                    amount={emi.amount}
                    currency={currency}
                    onEdit={() => props.onEditEMI(emi)}
                    onDelete={() => props.onDeleteEMI(emi.id!)}
                  />
                ))}
              </RecordTable>
            ))}

          {props.tab === 'schedule' &&
            (schedule.length === 0 ? (
              <EmptyState title="No schedule yet" actionLabel="Add EMI" onAction={props.onAddEMI}>
                The schedule splits each EMI into interest and principal once the loan has one.
              </EmptyState>
            ) : (
              <>
                <Text kind="muted" sx={{ mb: 2, maxWidth: '75ch' }}>
                  {loan.statementDate
                    ? 'Every payment after your statement, split at its rate, until the loan is repaid.'
                    : 'Each EMI split at the rate that makes the schedule repay the loan exactly. Extra payments are not included, so after a prepayment the real balance runs below this one.'}
                </Text>
                <RecordTable
                  columns={[
                    { label: 'Due' },
                    { label: 'EMI', align: 'right' },
                    { label: 'Interest', align: 'right' },
                    { label: 'Principal', align: 'right' },
                    { label: 'Balance after', align: 'right' },
                  ]}
                >
                  {schedule.map((row, index) => {
                    const past = row.date < today;
                    const cell = { color: past ? 'text.secondary' : undefined };
                    return (
                      // Two EMIs can fall on one day, so the date alone is not a key.
                      <TableRow key={index}>
                        <TableCell sx={cell}>{UIUtils.formatDate(row.date)}</TableCell>
                        <TableCell align="right" sx={cell}>
                          {money(row.payment)}
                        </TableCell>
                        <TableCell align="right" sx={cell}>
                          {money(row.interest)}
                        </TableCell>
                        <TableCell align="right" sx={cell}>
                          {money(row.principal)}
                        </TableCell>
                        <TableCell align="right" sx={cell}>
                          {money(row.balance)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </RecordTable>
              </>
            ))}
        </CardContent>
      </Card>
    </PageShell>
  );
}
