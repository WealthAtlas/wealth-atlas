import { useDraft } from '@/app/utils/useDraft';
import { useSave } from '@/app/utils/useSave';
import React, { useMemo } from 'react';
import { IAsset } from '../../../../domain/entities/assets/Asset';
import { ISIP, SIP } from '../../../../domain/entities/assets/SIP';
import { Frequency } from '../../../../domain/entities/shared/Frequency';
import { AssetService } from '../../../../domain/services/AssetService';
import { SIPFormDialog } from '../../../components/dialogs/SIPFormDialog';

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
      endDate: sipToEdit?.endDate || new Date(),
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
    });

  const title = sipToEdit ? 'Edit SIP' : 'Add New SIP';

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
