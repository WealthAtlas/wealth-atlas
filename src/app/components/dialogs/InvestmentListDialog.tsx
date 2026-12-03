import { IAsset } from '@/domain/entities/assets/Asset';
import { Investment, InvestmentType } from '@/domain/entities/assets/Investment';
import { TrendingDown, TrendingUp } from '@mui/icons-material';
import { Box, Card, CardContent, Grid, Typography } from '@mui/material';
import { RecordListDialog } from './RecordListDialog';
import { RecordTable } from './RecordTable';
import { InvestmentFormContainer } from '../../containers/assets/investment/InvestmentFormContainer';
import { InvestmentViewContainer } from '../../containers/assets/investment/InvestmentViewContainer';
import { UIUtils } from '../../utils/UIUtils';

export interface InvestmentListDialogProps {
  open: boolean;
  asset: IAsset;
  investments: Investment[];
  showAddTransaction: boolean;
  setShowAddTransaction: (show: boolean) => void;
  deleteInvestment: (id: number) => void;
  refresh: () => void;
  onClose: () => void;
}

export function InvestmentListDialog({
  open,
  asset,
  investments,
  showAddTransaction,
  setShowAddTransaction,
  deleteInvestment,
  refresh,
  onClose,
}: InvestmentListDialogProps) {
  // Calculate summary statistics
  const totalBuyTransactions = investments.filter(t => t.type === InvestmentType.BUY).length;
  const totalSellTransactions = investments.filter(t => t.type === InvestmentType.SELL).length;
  const totalInvested = investments
    .filter(t => t.type === InvestmentType.BUY)
    .reduce((sum, t) => sum + t.getTotalAmount(), 0);
  const totalRedeemed = investments
    .filter(t => t.type === InvestmentType.SELL)
    .reduce((sum, t) => sum + t.getTotalAmount(), 0);

  return (
    <>
      {showAddTransaction && (
        <InvestmentFormContainer
          open={showAddTransaction}
          asset={asset}
          investmentToEdit={undefined}
          onClose={() => {
            setShowAddTransaction(false);
            refresh();
          }}
        />
      )}
      <RecordListDialog
        open={open}
        title={`Transactions - ${asset.name}`}
        addLabel="Add Transaction"
        isEmpty={investments.length === 0}
        emptyTitle="No transactions found"
        emptyText="Start tracking your investments by adding your first transaction."
        emptyAddLabel="Add First Transaction"
        onAdd={() => setShowAddTransaction(true)}
        onClose={onClose}
      >
        <Box>
          {/* Summary Cards */}
          <Grid container spacing={2} sx={{ mb: 3 }}>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <Card variant="outlined">
                <CardContent sx={{ textAlign: 'center', py: 2 }}>
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      mb: 1,
                    }}
                  >
                    <TrendingUp color="success" sx={{ mr: 1 }} />
                    <Typography variant="h6" color="success.main">
                      {totalBuyTransactions}
                    </Typography>
                  </Box>
                  <Typography variant="body2" color="text.secondary">
                    Buy Orders
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <Card variant="outlined">
                <CardContent sx={{ textAlign: 'center', py: 2 }}>
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      mb: 1,
                    }}
                  >
                    <TrendingDown color="error" sx={{ mr: 1 }} />
                    <Typography variant="h6" color="error.main">
                      {totalSellTransactions}
                    </Typography>
                  </Box>
                  <Typography variant="body2" color="text.secondary">
                    Sell Orders
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <Card variant="outlined">
                <CardContent sx={{ textAlign: 'center', py: 2 }}>
                  <Typography variant="h6" color="success.main">
                    {UIUtils.formatCurrency(totalInvested, asset.currency)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Total Invested
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <Card variant="outlined">
                <CardContent sx={{ textAlign: 'center', py: 2 }}>
                  <Typography variant="h6" color="error.main">
                    {UIUtils.formatCurrency(totalRedeemed, asset.currency)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Total Redeemed
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          <RecordTable
            columns={[
              { label: 'Date' },
              { label: 'Type' },
              { label: 'Quantity', align: 'right' },
              { label: 'Unit Price', align: 'right' },
              { label: 'Total Amount', align: 'right' },
              { label: 'Actions', align: 'center' },
            ]}
          >
            {investments.map(transaction => (
              <InvestmentViewContainer
                key={transaction.id!}
                asset={asset}
                investmentId={transaction.id!}
                deleteInvestment={deleteInvestment}
              />
            ))}
          </RecordTable>
        </Box>
      </RecordListDialog>
    </>
  );
}
