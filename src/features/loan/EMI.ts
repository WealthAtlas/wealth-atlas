import { AbstractSchedule, IScheduleBase, validateSchedule } from '@/shared/AbstractSchedule';
import { isPositiveNumber, ValidationIssue } from '@/shared/ValidationIssue';
import { Payment } from './Payment';

export interface IEMI extends IScheduleBase {
  loanId: number;
  amount: number;
}

export class EMI extends AbstractSchedule<Payment> implements IEMI {
  public readonly loanId: number;
  public readonly amount: number;

  constructor({ id, loanId, amount, frequency, startDate, endDate, lastGeneratedDate }: IEMI) {
    super({ id, startDate, endDate, frequency, lastGeneratedDate });
    this.loanId = loanId;
    this.amount = amount;
  }

  /**
   * `emiId` is what makes the payment cascade work: editing or deleting an EMI
   * removes the payments it generated via `deleteByEMIId`, which can only find
   * rows that carry the reference back.
   */
  protected createDataForOccurrence(date: Date): Payment {
    return new Payment({
      id: undefined,
      emiId: this.id,
      date: date,
      amount: this.amount,
      description: 'EMI',
      loanId: this.loanId,
    });
  }
}

export function validateEMI(emi: IEMI): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!isPositiveNumber(emi.amount)) {
    issues.push({ field: 'amount', message: 'Amount must be greater than 0' });
  }
  if (!emi.loanId) {
    issues.push({ field: 'loanId', message: 'Schedule must belong to a loan' });
  }
  validateSchedule(emi, issues);

  return issues;
}
