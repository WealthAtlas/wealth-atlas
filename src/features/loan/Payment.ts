import { isPositiveNumber, isUsableDate, ValidationIssue } from '@/shared/ValidationIssue';
import { utcDay } from '@/shared/DateUtils';
export interface IPayment {
  id: number | undefined;
  loanId: number;
  emiId?: number;
  description: string;
  date: Date;
  amount: number;
}

export class Payment implements IPayment {
  public readonly id: number | undefined;
  public readonly loanId: number;
  public readonly emiId?: number;
  public readonly description: string;
  public readonly date: Date;
  public readonly amount: number;

  constructor({ id, loanId, emiId, date, amount, description }: IPayment) {
    this.id = id;
    this.loanId = loanId;
    this.emiId = emiId;
    this.date = utcDay(date);
    this.amount = amount;
    this.description = description;
  }
}

export function validatePayment(payment: IPayment): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!isPositiveNumber(payment.amount)) {
    issues.push({ field: 'amount', message: 'Amount must be greater than 0' });
  }
  if (!isUsableDate(payment.date)) {
    issues.push({ field: 'date', message: 'A valid date is required' });
  }
  if (!payment.loanId) {
    issues.push({ field: 'loanId', message: 'Payment must belong to a loan' });
  }

  return issues;
}
