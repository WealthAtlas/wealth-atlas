import {
  isPositiveNumber,
  isUsableDate,
  validateCurrency,
  ValidationIssue,
} from '@/shared/ValidationIssue';
import { Currency } from '@/shared/Currency';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { IRRCalculator, Transaction } from '@/shared/IRRCalculator';
import { EMI, IEMI } from './EMI';
import { IPayment, Payment } from './Payment';
import { addUtcDays, utcDay, utcToday } from '@/shared/DateUtils';

export interface ILoan {
  id: number | undefined;
  name: string;
  description: string;
  principalAmount: number;
  currency: Currency;
  startDate: Date;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * The balance left right after the last of `payments`, for a loan of
 * `principal` drawn on `startDate` that accrues at `annualRatePercent`.
 *
 * `payments` are already in date order. Interest compounds daily-exact on the
 * balance between one payment and the next: (1 + rate/100)^(days/365).
 * Do NOT clamp at zero inside the walk: the rate solver bisects on this, and
 * needs a balance that keeps falling (past zero) as payments outweigh interest.
 */
function balanceAfter(
  principal: number,
  startDate: Date,
  annualRatePercent: number,
  payments: { date: Date; amount: number }[]
): number {
  const growth = 1 + annualRatePercent / 100;
  let balance = principal;
  let from = startDate.getTime();
  for (const payment of payments) {
    const days = Math.max(0, payment.date.getTime() - from) / MS_PER_DAY;
    balance = balance * Math.pow(growth, days / 365) - payment.amount;
    from = Math.max(from, payment.date.getTime());
  }
  return balance;
}

/** One scheduled instalment, split at the loan's own rate. Amounts are rounded to the cent. */
export interface AmortisationRow {
  date: Date;
  payment: number;
  interest: number;
  principal: number;
  /** What is owed once this instalment is paid. */
  balance: number;
}

const toCents = (amount: number) => Math.round(amount * 100) / 100;

export class Loan implements ILoan {
  public readonly id: number | undefined;
  public readonly name: string;
  public readonly description: string;
  public readonly principalAmount: number;
  public readonly currency: Currency;
  public readonly startDate: Date;
  public readonly payments: Payment[];
  public readonly emis: EMI[];

  constructor({
    id,
    name,
    principalAmount,
    currency,
    startDate,
    description,
    payments,
    emis,
  }: ILoan & { payments: IPayment[]; emis: IEMI[] }) {
    this.id = id;
    this.name = name;
    this.description = description;
    this.principalAmount = principalAmount;
    this.currency = currency;
    this.startDate = utcDay(startDate);
    this.payments = payments.map(payment => new Payment(payment));
    this.emis = emis.map(emi => new EMI(emi));
  }

  public getIRR(): number {
    // A schedule that does not yet repay the principal has no meaningful rate.
    if (this.getScheduledTotal() < this.principalAmount) return 0;

    const transactions: Transaction[] = this.getScheduledPayments().map(payment => ({
      date: new Date(payment.date),
      amount: payment.amount,
    }));

    return -IRRCalculator.getInstance().calculateIRR({
      transactions: transactions,
      value: this.principalAmount,
      valueUpdatedOn:
        transactions.length > 0 ? transactions[transactions.length - 1]?.date : new Date(),
    });
  }

  /**
   * What the loan costs to repay: the scheduled total, but never less than the
   * principal. A loan whose EMIs are not entered yet, or only partly, still
   * owes what was borrowed -- without the floor a new one read as fully paid.
   */
  public getTotalAmount(): number {
    return Math.max(this.getScheduledTotal(), this.principalAmount);
  }

  private getScheduledTotal(): number {
    return this.getScheduledPayments().reduce((sum, payment) => sum + payment.amount, 0);
  }

  /** With a converter: in the primary currency, each payment at the rate of its year. */
  public getPaidAmount(converter?: CurrencyConverter): number {
    return this.payments.reduce(
      (sum, payment) => sum + this.inPrimary(payment.amount, payment.date, converter),
      0
    );
  }

  private inPrimary(amount: number, date: Date, converter?: CurrencyConverter): number {
    return converter ? converter.toBase(amount, this.currency, date) : amount;
  }

  public getOutstandingAmount(): number {
    return this.getTotalAmount() - this.getPaidAmount();
  }

  /**
   * What is still owed today: the principal, grown at the loan's own rate and
   * reduced by every payment actually made. This — not `getOutstandingAmount`,
   * which still includes interest not yet charged — is what net worth subtracts.
   *
   * The rate comes from the EMI schedule alone where that repays the loan, so a
   * manual prepayment lowers the balance instead of being read as a cheaper loan.
   * A schedule already shortened by prepayments only repays with them, so then
   * they join the rate. A loan neither repays has no rate; it owes principal − paid.
   */
  public getOutstandingPrincipal(): number {
    const today = utcToday();
    // balanceAfter walks in date order; rows load in id order, so a late-entered prepayment comes last.
    const paid = this.payments
      .filter(payment => payment.date <= today)
      .sort((a, b) => a.date.getTime() - b.date.getTime());
    const { rate } = this.getRateBasis();
    const balance =
      rate === undefined
        ? this.principalAmount - paid.reduce((sum, payment) => sum + payment.amount, 0)
        : balanceAfter(this.principalAmount, this.startDate, rate, paid);
    // To the cent: the solved rate leaves float dust at the end of a schedule.
    return Math.max(0, toCents(balance));
  }

  /**
   * The payments the loan's rate is solved from, and that rate: the EMI schedule
   * if it repays the principal, else the EMIs with the manual payments, else the
   * EMIs with no rate.
   */
  private getRateBasis(): { rate: number | undefined; schedule: Payment[] } {
    const emis = this.getEmiOccurrences();
    const emiRate = this.solveRate(emis);
    if (emiRate !== undefined) return { rate: emiRate, schedule: emis };
    const all = this.getScheduledPayments();
    const allRate = this.solveRate(all);
    return allRate !== undefined
      ? { rate: allRate, schedule: all }
      : { rate: undefined, schedule: emis };
  }

  /**
   * The annual rate (percent) at which walking `schedule` ends at exactly zero —
   * solved from the walk itself rather than taken from `getIRR()`, whose
   * under-a-year rule would leave a balance where the schedule says none.
   * `undefined` when the schedule does not repay the principal.
   */
  private solveRate(schedule: Payment[]): number | undefined {
    const remaining = (rate: number) =>
      balanceAfter(this.principalAmount, this.startDate, rate, schedule);

    if (schedule.length === 0 || remaining(0) > 0) return undefined;
    // The remaining balance rises with the rate, so bracket the root and bisect.
    let low = 0;
    let high = 100;
    while (remaining(high) < 0 && high < 1e6) high *= 2;
    for (let i = 0; i < 200; i++) {
      const mid = (low + high) / 2;
      if (remaining(mid) < 0) low = mid;
      else high = mid;
    }
    return (low + high) / 2;
  }

  private getEmiOccurrences(): Payment[] {
    return this.emis
      .flatMap(emi => emi.getAllOccurrences())
      .sort((a, b) => a.date.getTime() - b.date.getTime());
  }

  /**
   * Every EMI instalment split into interest and principal, at the rate that
   * makes the schedule repay the loan exactly — the same rate
   * `getOutstandingPrincipal` grows the balance at. Manual prepayments are rows
   * only when the EMIs alone would not repay the loan (see `getRateBasis`).
   *
   * Without such a rate (the schedule does not yet repay the principal) every
   * instalment is all principal and the balance left over is what is not
   * scheduled yet.
   */
  public getAmortisation(): AmortisationRow[] {
    const { rate, schedule } = this.getRateBasis();
    const growth = 1 + (rate ?? 0) / 100;
    let balance = this.principalAmount;
    let from = this.startDate.getTime();
    return schedule.map(({ date, amount }) => {
      const days = Math.max(0, date.getTime() - from) / MS_PER_DAY;
      const interest = balance * (Math.pow(growth, days / 365) - 1);
      balance += interest - amount;
      from = Math.max(from, date.getTime());
      return {
        date,
        payment: amount,
        interest: toCents(interest),
        principal: toCents(amount - interest),
        balance: Math.max(0, toCents(balance)),
      };
    });
  }

  /**
   * Repayments minus the principal. With a converter: in the primary currency, each repayment
   * at its year's rate and the principal at the start year's, so currency movement over the
   * loan's life is part of what it cost (it can come out negative).
   */
  public getInterestAmount(converter?: CurrencyConverter): number {
    if (this.getScheduledTotal() < this.principalAmount) return 0;
    const repaid = this.getScheduledPayments().reduce(
      (sum, payment) => sum + this.inPrimary(payment.amount, payment.date, converter),
      0
    );
    return repaid - this.inPrimary(this.principalAmount, this.startDate, converter);
  }

  /**
   * Total interest as a share of the principal, over the whole life of the
   * loan -- not annualised, unlike `getIRR()`. A 12% IRR on a 20-year loan and
   * a 12% IRR on a 2-year loan cost very different multiples of the principal;
   * this is the figure that answers "how much do I pay back in total, as a
   * percentage of what I borrowed".
   */
  public getOverallInterestRate(): number {
    return this.principalAmount > 0 ? (this.getInterestAmount() / this.principalAmount) * 100 : 0;
  }

  public isFullyPaid(): boolean {
    return this.getOutstandingAmount() <= 0;
  }

  public getNextPaymentDate(): Date | undefined {
    // A payment due today is still pending (`>=`, not a comparison with `new Date()`).
    const dates = this.emis
      .map(schedule => schedule.getNextOccurrenceOnOrAfter())
      .filter((date): date is Date => date != null);
    return dates.length > 0 ? new Date(Math.min(...dates.map(date => date.getTime()))) : undefined;
  }

  public getPendingPaymentsCount(): number {
    return this.emis
      .flatMap(schedule => schedule.getPendingOccurrences())
      .map(occurrence => occurrence.date)
      .filter(date => date >= utcToday()).length;
  }

  /** Instalments due before today that no payment has been generated for. */
  public getOverduePaymentsCount(): number {
    const yesterday = addUtcDays(utcToday(), -1);
    return this.emis.flatMap(schedule => schedule.getPendingOccurrences(yesterday)).length;
  }

  public getPaidPaymentsCount(): number {
    return this.payments.length;
  }

  /**
   * The full set of instalments a loan's cost is measured against: every EMI
   * occurrence its schedules describe, from `startDate` to `endDate`,
   * regardless of how many have actually been generated as `Payment` rows or
   * marked paid -- plus any payment recorded outside an EMI schedule (a
   * manual prepayment, `emiId` unset), which no schedule knows about and so
   * must be taken from the actual record. Basing this on `this.payments` for
   * the EMI-linked share instead would make `getIRR()`/`getTotalAmount()`
   * drift as instalments get materialized, and would silently drop every
   * instalment past today for a schedule left open-ended.
   */
  private getScheduledPayments(): Payment[] {
    const manualPayments = this.payments.filter(payment => payment.emiId == null);
    const emiPayments = this.emis.flatMap(emi => emi.getAllOccurrences());
    return manualPayments.concat(emiPayments).sort((a, b) => a.date.getTime() - b.date.getTime());
  }
}

export function validateLoan(loan: ILoan): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!loan.name || loan.name.trim() === '') {
    issues.push({ field: 'name', message: 'Name is required' });
  }
  if (!isPositiveNumber(loan.principalAmount)) {
    issues.push({ field: 'principalAmount', message: 'Principal must be greater than 0' });
  }
  validateCurrency(loan.currency, issues);
  if (!isUsableDate(loan.startDate)) {
    issues.push({ field: 'startDate', message: 'A valid start date is required' });
  }

  return issues;
}
