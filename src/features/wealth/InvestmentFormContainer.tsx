import { useDraft } from '@/ui/useDraft';
import { useSave } from '@/ui/useSave';
import { InvestmentFormDialog, PriceEntry } from './InvestmentFormDialog';
import { IAsset } from './Asset';
import { IInvestment, Investment, InvestmentType, totalFromUnitPrice } from './Investment';
import { AssetService } from './AssetService';
import React, { useMemo, useState } from 'react';

export interface InestmentFormContainerProps {
  open: boolean;
  asset: IAsset;
  investmentToEdit?: IInvestment | undefined;
  onClose: () => void;
}

export function InvestmentFormContainer({
  open,
  asset,
  investmentToEdit: transactionToEdit,
  onClose,
}: InestmentFormContainerProps) {
  const initialInvestment: IInvestment = React.useMemo(
    () => ({
      id: transactionToEdit?.id || undefined,
      assetId: transactionToEdit?.assetId || asset?.id || 0,
      type: transactionToEdit?.type || InvestmentType.BUY,
      quantity: transactionToEdit?.quantity ?? 0,
      totalAmount: transactionToEdit?.totalAmount || 0,
      date: transactionToEdit?.date || new Date(),
    }),
    [transactionToEdit, asset]
  );

  const [investment, setInvestment] = useDraft(open, initialInvestment);
  // Mounted per use, so this starts empty each time the form opens.
  const [priceEntry, setPriceEntry] = useState<PriceEntry>({ unitPrice: 0, fees: 0 });

  // While a price per unit is entered, the total follows it.
  const withPrice = (next: IInvestment, entry: PriceEntry): IInvestment =>
    entry.unitPrice > 0
      ? {
          ...next,
          totalAmount: totalFromUnitPrice(next.type, entry.unitPrice, next.quantity, entry.fees),
        }
      : next;

  const assetService = useMemo(() => new AssetService(), []);

  const { isSubmitting, save } = useSave(onClose, 'transaction');

  const handleSubmit = () =>
    save(async () => {
      const transactionEntity = new Investment({
        id: investment.id,
        assetId: asset.id!,
        quantity: investment.quantity ?? 0,
        totalAmount: investment.totalAmount,
        date: investment.date,
        type: investment.type,
      });

      if (transactionToEdit) {
        await assetService.updateInvestment(transactionEntity);
      } else {
        await assetService.addInvestment(transactionEntity);
      }
    });

  const title = transactionToEdit ? 'Edit transaction' : 'Add transaction';

  return (
    <InvestmentFormDialog
      open={open}
      title={title}
      investment={investment}
      priceEntry={priceEntry}
      isSubmitting={isSubmitting}
      asset={asset}
      onClose={onClose}
      onSubmit={handleSubmit}
      onTransactionChange={next => {
        if (next.type !== InvestmentType.DIVIDEND)
          return setInvestment(withPrice(next, priceEntry));
        // Units and a price typed before switching would otherwise block Save or set the total.
        setPriceEntry({ unitPrice: 0, fees: 0 });
        setInvestment({ ...next, quantity: undefined });
      }}
      onPriceEntryChange={entry => {
        setPriceEntry(entry);
        setInvestment(withPrice(investment, entry));
      }}
    />
  );
}
