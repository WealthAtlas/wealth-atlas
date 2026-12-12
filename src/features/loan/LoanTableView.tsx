import { formatRate } from '@/shared/NumberFormat';
import { UIUtils } from '@/ui/UIUtils';
import { Loan } from './Loan';
import { daysBetween, utcToday } from '@/shared/DateUtils';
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
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';

export function LoanStatusChip({ loan }: { loan: Loan }) {
  if (loan.isFullyPaid()) return <Chip size="small" color="success" label="Paid off" />;
  const overdue = loan.getOverduePaymentsCount();
  if (overdue > 0) return <Chip size="small" color="error" label={`${overdue} overdue`} />;
  return <Chip size="small" variant="outlined" label="Active" />;
}

/** The next instalment's date and how far off it is; a dash when none is scheduled. */
export function NextPayment({ loan }: { loan: Loan }) {
  const next = loan.isFullyPaid() ? undefined : loan.getNextPaymentDate();
  if (!next) return <>—</>;
  const days = daysBetween(utcToday(), next);
  return (
    <>
      <Typography variant="body2" component="span" display="block">
        {UIUtils.formatDate(next)}
      </Typography>
      <Typography variant="caption" color={days <= 7 ? 'warning.main' : 'text.secondary'}>
        {days === 0 ? 'Due today' : days === 1 ? 'Tomorrow' : `In ${days} days`}
      </Typography>
    </>
  );
}

/** The loan's annual cost; a dash while the schedule does not repay it and there is no rate. */
export function LoanRate({ loan }: { loan: Loan }) {
  const irr = loan.getIRR();
  return <>{irr ? formatRate(irr) : '—'}</>;
}

export interface LoanTableViewProps {
  loans: Loan[];
  onOpen: (id: number) => void;
}

export function LoanTableView({ loans, onOpen }: LoanTableViewProps) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));

  if (!isDesktop) {
    return (
      <Card>
        {loans.map((loan, index) => (
          <CardActionArea
            key={loan.id}
            onClick={() => onOpen(loan.id!)}
            sx={{ px: 2, py: 1.5, borderTop: index === 0 ? 0 : 1, borderColor: 'divider' }}
          >
            <Stack direction="row" justifyContent="space-between" spacing={2}>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" fontWeight={600} noWrap>
                  {loan.name}
                </Typography>
                <LoanStatusChip loan={loan} />
              </Box>
              <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                <Typography variant="body2" fontWeight={600}>
                  {UIUtils.formatCurrency(loan.getOutstandingPrincipal(), loan.currency)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  outstanding
                </Typography>
              </Box>
            </Stack>
          </CardActionArea>
        ))}
      </Card>
    );
  }

  return (
    <Card>
      <TableContainer>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Loan</TableCell>
              <TableCell align="right">Outstanding principal</TableCell>
              <TableCell align="right">Paid so far</TableCell>
              <TableCell align="right">Rate</TableCell>
              <TableCell>Next payment</TableCell>
              <TableCell>Status</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loans.map(loan => (
              <TableRow
                key={loan.id}
                hover
                onClick={() => onOpen(loan.id!)}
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
                      onOpen(loan.id!);
                    }}
                    sx={{ textAlign: 'left' }}
                  >
                    {loan.name}
                  </Link>
                  <Typography variant="caption" color="text.secondary" display="block">
                    {UIUtils.formatCurrency(loan.principalAmount, loan.currency)} borrowed{' '}
                    {UIUtils.formatDate(loan.startDate)}
                  </Typography>
                </TableCell>
                <TableCell align="right">
                  <Typography variant="body2" fontWeight={600}>
                    {UIUtils.formatCurrency(loan.getOutstandingPrincipal(), loan.currency)}
                  </Typography>
                </TableCell>
                <TableCell align="right">
                  {UIUtils.formatCurrency(loan.getPaidAmount(), loan.currency)}
                </TableCell>
                <TableCell align="right">
                  <LoanRate loan={loan} />
                </TableCell>
                <TableCell>
                  <NextPayment loan={loan} />
                </TableCell>
                <TableCell>
                  <LoanStatusChip loan={loan} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Card>
  );
}
