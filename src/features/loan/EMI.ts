import { AbstractSchedule, IScheduleBase, validateSchedule } from '@/shared/AbstractSchedule';
import { isPositiveNumber, ValidationIssue } from '@/shared/ValidationIssue';
import { Payment } from './Payment';

export interface IEMI extends IScheduleBase {
  loanId: number;
  name: string;
  amount: number;
}

export class EMI extends AbstractSchedule<Payment> implements IEMI {
  public readonly loanId: number;
  public readonly name: string;
  public readonly amount: number;

  constructor({
    id,
    loanId,
    name,
    amount,
    frequency,
    startDate,
    endDate,
    lastGeneratedDate,
  }: IEMI) {
    super({ id, startDate, endDate, frequency, lastGeneratedDate });
    this.loanId = loanId;
    this.name = name;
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
      description: this.name,
      loanId: this.loanId,
    });
  }
}

export function validateEMI(emi: IEMI): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!emi.name || emi.name.trim() === '') {
    issues.push({ field: 'name', message: 'Name is required' });
  }
  if (!isPositiveNumber(emi.amount)) {
    issues.push({ field: 'amount', message: 'Amount must be greater than 0' });
  }
  if (!emi.loanId) {
    issues.push({ field: 'loanId', message: 'Schedule must belong to a loan' });
  }
  validateSchedule(emi, issues);

  return issues;
}
