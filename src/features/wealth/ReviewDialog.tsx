import { Currency } from '@/shared/Currency';
import { AmountField } from '@/ui/AmountField';
import { FormDialog } from '@/ui/FormDialog';

export interface ReviewDialogProps {
  amount: number;
  currency: Currency;
  onChange: (amount: number) => void;
  onClose: () => void;
  onReview: () => void;
}

export function ReviewDialog({ amount, currency, onChange, onClose, onReview }: ReviewDialogProps) {
  return (
    <FormDialog
      open
      title="Review with Claude"
      subtitle="Says of each asset whether to add, keep, pause or move, and where new money goes. Goals due soon come first, then the smallest group. Claude looks each fund up on the web, which takes some minutes. It gets names and your plan's “Review rules”, never amounts."
      maxWidth="sm"
      isSubmitting={false}
      canSubmit={Math.round(amount) >= 1}
      submitLabel="Review"
      onClose={onClose}
      onSubmit={onReview}
    >
      <AmountField
        autoFocus
        label="New money to invest"
        currency={currency}
        value={amount}
        onValueChange={onChange}
        sx={{ mt: 1 }}
      />
    </FormDialog>
  );
}
