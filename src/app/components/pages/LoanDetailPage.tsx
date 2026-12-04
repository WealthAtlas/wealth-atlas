import { EmptyState } from '@/app/components/common/EmptyState';
import { PageShell } from '@/app/components/common/PageShell';
import { StatRow } from '@/app/components/common/StatRow';
import { RecordTable } from '@/app/components/dialogs/RecordTable';
import { LoanRate, LoanStatusChip, NextPayment } from '@/app/components/views/LoanTableView';
import { PaymentView } from '@/app/components/views/PaymentView';
import { ScheduleRowView } from '@/app/components/views/ScheduleRowView';
import { UIUtils } from '@/app/utils/UIUtils';
import { EMI } from '@/domain/entities/loans/EMI';
import { Loan } from '@/domain/entities/loans/Loan';
import { Payment } from '@/domain/entities/loans/Payment';
import { utcToday } from '@/domain/utils/DateUtils';
import { Delete, Edit, EventRepeat } from '@mui/icons-material';
import {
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
  Typography,
} from '@mui/material';

export type LoanDetailTab = 'payments' | 'emis' | 'schedule';

export interface LoanDetailPageProps {
  loan: Loan | undefined;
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
        <Skeleton variant="rounded" height={420} sx={{ borderRadius: 3 }} />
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
          <Typography variant="body2" color="text.secondary">
            {money(loan.principalAmount)} borrowed on {UIUtils.formatDate(loan.startDate)}
          </Typography>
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
            value: money(loan.getInterestAmount()),
          },
        ]}
      />

      <Card sx={{ mb: 3 }}>
        <CardContent sx={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <Box sx={{ flex: '1 1 320px' }}>
            <Typography variant="body2" color="text.secondary" gutterBottom>
              {repaidShare.toFixed(0)}% of the principal repaid
            </Typography>
            <LinearProgress
              variant="determinate"
              value={repaidShare}
              color="success"
              aria-label="Principal repaid"
              sx={{ height: 8, borderRadius: 4 }}
            />
            {loan.description && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 2, maxWidth: '75ch' }}>
                {loan.description}
              </Typography>
            )}
          </Box>
          <Box>
            <Typography variant="body2" color="text.secondary">
              Next payment
            </Typography>
            <NextPayment loan={loan} />
          </Box>
        </CardContent>
      </Card>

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
                    title={emi.name}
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
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2, maxWidth: '75ch' }}>
                  Each EMI split at the rate that makes the schedule repay the loan exactly. Extra
                  payments are not included, so after a prepayment the real balance runs below this
                  one.
                </Typography>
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
