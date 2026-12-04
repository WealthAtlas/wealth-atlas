import { LoanDetailPage, LoanDetailTab } from '@/app/components/pages/LoanDetailPage';
import { useNotification } from '@/app/components/providers/NotificationContext';
import { useConfirmDelete } from '@/app/utils/useConfirmDelete';
import { useLoaded } from '@/app/utils/useLoaded';
import { EMI } from '@/domain/entities/loans/EMI';
import { Payment } from '@/domain/entities/loans/Payment';
import { LoanService } from '@/domain/services/LoanService';
import { Logger } from '@/domain/utils/Logger';
import { useCallback, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { EMIFormContainer } from './emi/EMIFormContainer';
import { LoanFormContainer } from './LoanFormContainer';
import { PaymentFormContainer } from './payment/PaymentFormContainer';

/** `/loans/:id`: one loan, its payments, EMIs and schedule, loaded once and passed down. */
export function LoanDetailContainer() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const { notify } = useNotification();
  const loanService = useMemo(() => new LoanService(), []);
  const [tab, setTab] = useState<LoanDetailTab>('payments');
  const [editingLoan, setEditingLoan] = useState(false);
  const [paymentForm, setPaymentForm] = useState<Payment | 'new'>();
  const [emiForm, setEmiForm] = useState<EMI | 'new'>();
  const [confirmDelete, confirmDialog] = useConfirmDelete();

  const [loan, reload, isLoading] = useLoaded(
    useCallback(
      // A malformed id is not a key Dexie accepts; it is simply no loan.
      () => (Number.isInteger(id) ? loanService.findLoan(id) : Promise.resolve(undefined)),
      [loanService, id]
    ),
    undefined,
    'loan'
  );

  const attempt = useCallback(
    async (work: () => Promise<void>, failure: string) => {
      try {
        await work();
      } catch (error) {
        Logger.error(failure, error);
        notify(failure, 'error');
      }
    },
    [notify]
  );

  const backToList = useCallback(() => navigate('/loans'), [navigate]);

  return (
    <>
      <LoanDetailPage
        loan={loan}
        isLoading={isLoading}
        tab={tab}
        onTabChange={setTab}
        onBack={backToList}
        onEdit={() => setEditingLoan(true)}
        onDelete={() =>
          confirmDelete(
            `Delete ${loan?.name ?? 'this loan'}?`,
            'Its payments and EMI schedules are deleted with it. This cannot be undone.',
            () =>
              void attempt(async () => {
                await loanService.deleteLoan(id);
                backToList();
              }, 'Could not delete the loan')
          )
        }
        onAddPayment={() => setPaymentForm('new')}
        onEditPayment={setPaymentForm}
        onDeletePayment={paymentId =>
          confirmDelete(
            'Delete this payment?',
            "The loan's balance is recalculated without it. This cannot be undone.",
            () =>
              void attempt(async () => {
                await loanService.deletePayment(paymentId);
                await reload();
              }, 'Could not delete the payment')
          )
        }
        onAddEMI={() => setEmiForm('new')}
        onEditEMI={setEmiForm}
        onDeleteEMI={emiId =>
          confirmDelete(
            'Delete this EMI and its history?',
            'Every payment this EMI has generated is deleted with it. To stop future instalments and keep the history, edit the EMI and set an end date instead.',
            () =>
              void attempt(async () => {
                await loanService.deletePaymentSchedule(emiId);
                await reload();
              }, 'Could not delete the EMI')
          )
        }
      />

      {loan && (
        <>
          <LoanFormContainer
            loanToEdit={loan}
            open={editingLoan}
            onClose={() => {
              setEditingLoan(false);
              void reload();
            }}
          />
          {/* Mounted per use, so each opening starts from the row it was given. */}
          {paymentForm && (
            <PaymentFormContainer
              open
              loan={loan}
              paymentToEdit={paymentForm === 'new' ? undefined : paymentForm}
              onClose={() => {
                setPaymentForm(undefined);
                void reload();
              }}
            />
          )}
          {emiForm && (
            <EMIFormContainer
              open
              loan={loan}
              emiToEdit={emiForm === 'new' ? undefined : emiForm}
              onClose={() => {
                setEmiForm(undefined);
                void reload();
              }}
            />
          )}
        </>
      )}
      {confirmDialog}
    </>
  );
}
