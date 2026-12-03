import { IAsset } from '../../../domain/entities/assets/Asset';
import { SIP } from '../../../domain/entities/assets/SIP';
import { SIPFormContainer } from '../../containers/assets/sip/SIPFormContainer';
import { SIPViewContainer } from '../../containers/assets/sip/SIPViewContainer';

import { RecordListDialog } from './RecordListDialog';
import { ScheduleTable } from './ScheduleTable';

export interface SIPListDialogProps {
  open: boolean;
  asset: IAsset;
  sips: SIP[];
  showAddTransaction: boolean;
  setShowAddTransaction: (show: boolean) => void;
  deleteSIP: (id: number) => void;
  refresh: () => void;
  onClose: () => void;
}

export function SIPListDialog({
  open,
  asset,
  sips,
  showAddTransaction,
  setShowAddTransaction,
  deleteSIP,
  refresh,
  onClose,
}: SIPListDialogProps) {
  return (
    <>
      {showAddTransaction && (
        <SIPFormContainer
          open={showAddTransaction}
          asset={asset}
          sipToEdit={undefined}
          onClose={() => {
            setShowAddTransaction(false);
            refresh();
          }}
        />
      )}
      <RecordListDialog
        open={open}
        title={`SIP Schedules - ${asset.name}`}
        addLabel="Add SIP"
        isEmpty={sips.length === 0}
        emptyTitle="No SIP schedules found"
        emptyText="Start tracking your systematic investments by adding your first SIP schedule."
        emptyAddLabel="Add First SIP"
        onAdd={() => setShowAddTransaction(true)}
        onClose={onClose}
      >
        <ScheduleTable noun="SIP" count={sips.length}>
          {sips.map(sip => (
            <SIPViewContainer key={sip.id!} asset={asset} sipId={sip.id!} deleteSIP={deleteSIP} />
          ))}
        </ScheduleTable>
      </RecordListDialog>
    </>
  );
}
