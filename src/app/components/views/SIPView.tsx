import { Schedule } from '@mui/icons-material';
import { IAsset } from '../../../domain/entities/assets/Asset';
import { SIP } from '../../../domain/entities/assets/SIP';
import { SIPFormContainer } from '../../containers/assets/sip/SIPFormContainer';
import { ScheduleRowView } from './ScheduleRowView';

export interface SIPViewProps {
  asset: IAsset;
  sip: SIP;
  showTransactionEdit: boolean;
  setShowTransactionEdit: (show: boolean) => void;
  deleteSIP: (id: number) => void;
  refresh: () => void;
}

export function SIPView({
  asset,
  sip,
  showTransactionEdit,
  setShowTransactionEdit,
  deleteSIP,
  refresh,
}: SIPViewProps) {
  return (
    <>
      {showTransactionEdit && (
        <SIPFormContainer
          open={showTransactionEdit}
          asset={asset}
          sipToEdit={sip}
          onClose={() => {
            setShowTransactionEdit(false);
            refresh();
          }}
        />
      )}
      <ScheduleRowView
        noun="SIP"
        icon={<Schedule fontSize="small" color="primary" />}
        title={`SIP #${sip.id}`}
        schedule={sip}
        amount={sip.price}
        currency={asset.currency}
        onEdit={() => setShowTransactionEdit(true)}
        onDelete={() => deleteSIP(sip.id!)}
      />
    </>
  );
}
