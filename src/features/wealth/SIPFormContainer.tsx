import { AutoSyncService } from '@/platform/sync/AutoSyncService';
import { Logger } from '@/shared/Logger';
import { useDraft } from '@/ui/useDraft';
import { useSave } from '@/ui/useSave';
import React, { useMemo } from 'react';
import { IAsset } from './Asset';
import { ISIP, SIP } from './SIP';
import { Frequency } from '@/shared/Frequency';
import { AssetService } from './AssetService';
import { SIPFormDialog } from './SIPFormDialog';

export interface SIPFormContainerProps {
  open: boolean;
  asset: IAsset;
  sipToEdit?: SIP | undefined;
  onClose: () => void;
}

export function SIPFormContainer({ open, asset, sipToEdit, onClose }: SIPFormContainerProps) {
  const initialSIP: ISIP = React.useMemo(
    () => ({
      id: sipToEdit?.id || undefined,
      assetId: sipToEdit?.assetId || asset?.id || 0,
      price: sipToEdit?.price || 0,
      quantity: sipToEdit?.quantity,
      frequency: sipToEdit?.frequency || Frequency.MONTHLY,
      startDate: sipToEdit?.startDate || new Date(),
      endDate: sipToEdit ? sipToEdit.endDate : new Date(),
    }),
    [sipToEdit, asset]
  );

  const [sip, setSIP] = useDraft(open, initialSIP);
  const assetService = useMemo(() => new AssetService(), []);

  const { isSubmitting, save } = useSave(onClose, 'SIP');

  const handleSubmit = () =>
    save(async () => {
      const sipEntity = new SIP({
        id: sip.id,
        assetId: sip.assetId,
        price: sip.price,
        quantity: sip.quantity,
        frequency: sip.frequency,
        startDate: sip.startDate,
        endDate: sip.endDate,
      });

      if (sipToEdit) {
        await assetService.updateSIP(sipEntity);
      } else {
        await assetService.addSIP(sipEntity);
      }
      // Now, not at the next launch. Suppressed like the startup run: derived rows.
      // The schedule is saved by now, so a failure must not invite a second save.
      await AutoSyncService.withoutScheduling(() => assetService.createSIPInvestments()).catch(
        error => Logger.warn('Could not create the due SIP rows; the next launch will:', error)
      );
    });

  const title = sipToEdit ? 'Edit recurring investment (SIP)' : 'Add recurring investment (SIP)';

  return (
    <SIPFormDialog
      open={open}
      title={title}
      sip={sip}
      isSubmitting={isSubmitting}
      asset={asset}
      onClose={onClose}
      onSubmit={handleSubmit}
      onSIPChange={setSIP}
    />
  );
}
