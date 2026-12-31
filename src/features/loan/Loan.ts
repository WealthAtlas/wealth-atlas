import {
  isPositiveNumber,
  isUsableDate,
  validateCurrency,
  ValidationIssue,
} from '@/shared/ValidationIssue';
import { Currency } from '@/shared/Currency';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { EMI, IEMI } from './EMI';
import { IPayment, Payment } from './Payment';
import { addUtcDays, utcDay, utcToday } from '@/shared/DateUtils';
import { stepByFrequency } from '@/shared/AbstractSchedule';

export interface ILoan {
  id: number | undefined;
  name: string;
  description: string;
  principalAmount: number;
  currency: Currency;
  startDate: Date;
  /** The lender's latest statement: all three or none. They replace what the EMIs can only suggest. */
  statementDate?: Date;
  /** The principal owed at the end of that day, after its payments. */
  statementBalance?: number;
  /** Percent a year as the lender quotes it: a twelfth is charged each month. */
  statementRate?: number;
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

/** Until a schedule that never repays its loan is given up. */
const LONGEST_YEARS = 100;

/** What is owed at the end of a day, and the yearly growth of it in percent. */
interface Statement {
  date: Date;
  balance: number;
  rate: number;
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
  public readonly statementDate?: Date;
  public readonly statementBalance?: number;
  public readonly statementRate?: number;
  public readonly payments: Payment[];
  public readonly emis: EMI[];

  constructor({
    id,
    name,
    principalAmount,
    currency,
    startDate,
    description,
    statementDate,
    statementBalance,
    statementRate,
    payments,
    emis,
  }: ILoan & { payments: IPayment[]; emis: IEMI[] }) {
    this.id = id;
    this.name = name;
    this.description = description;
    this.principalAmount = principalAmount;
    this.currency = currency;
    this.startDate = utcDay(startDate);
    this.statementDate = statementDate && utcDay(statementDate);
    this.statementBalance = statementBalance;
    this.statementRate = statementRate;
    this.payments = payments.map(payment => new Payment(payment));
    this.emis = emis.map(emi => new EMI(emi));
  }

  /** The statement, with its rate as the yearly growth of the balance. */
  private getStatement(): Statement | undefined {
    const { statementDate, statementBalance, statementRate } = this;
    if (!statementDate || statementBalance === undefined || statementRate === undefined)
      return undefined;
    const rate = (Math.pow(1 + statementRate / 1200, 12) - 1) * 100;
    return { date: statementDate, balance: statementBalance, rate };
  }

  /**
   * Whether the figures need a newer statement, or a first one: after a prepayment or a second EMI (a reset)
   * the EMIs can't show what is owed. With a statement: when the EMI was replaced or joined after it, or
   * when the EMIs have ended and something is still owed.
   */
  public needsStatement(): boolean {
    if (this.isFullyPaid()) return false;
    const date = this.getStatement()?.date;
    if (!date) return this.emis.length > 1 || this.payments.some(payment => payment.emiId == null);
    const isAfter = (emi: EMI) => !emi.endDate || emi.endDate > date;
    // One that began after it is covered when the others had ended by then: it was changed before the statement.
    const isReplaced = this.emis.some(
      emi => emi.startDate > date && this.emis.some(other => other !== emi && isAfter(other))
    );
    return isReplaced || (this.haveEmisEnded() && this.emis.some(isAfter));
  }

  private haveEmisEnded(): boolean {
    const today = utcToday();
    return this.emis.length > 0 && this.emis.every(emi => emi.endDate && emi.endDate < today);
  }

  /** The yearly rate (percent) the loan charges; 0 while the schedule does not repay it. */
  public getIRR(): number {
    return this.getRateBasis().rate ?? 0;
  }

  /** Whether a rate can be solved. Without one the interest is unknown, not zero. */
  public hasInterestRate(): boolean {
    return this.getRateBasis().rate !== undefined;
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
    const statement = this.getStatement();
    if (!statement) return this.getTotalAmount() - this.getPaidAmount();
    // Never below what is owed: the EMIs entered may not repay it.
    return Math.max(
      this.getOutstandingPrincipal(),
      this.getPaymentsToCome(statement).reduce((sum, payment) => sum + payment.amount, 0)
    );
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
   *
   * With a statement none of that is guessed: its balance, grown at its rate, less what was paid since.
   */
  public getOutstandingPrincipal(): number {
    const today = utcToday();
    const statement = this.getStatement();
    if (statement) {
      const since = this.getPaymentsSince(statement.date);
      const owed = balanceAfter(statement.balance, statement.date, statement.rate, since);
      // Interest by days, and an EMI in whole rupees, leave a little after the last instalment. A missed one leaves more.
      const isRest = since.length > 0 && this.haveEmisEnded() && owed < this.emis[0].amount / 2;
      return isRest ? 0 : Math.max(0, toCents(owed));
    }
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

  /** The payments made after a day until today, in date order. */
  private getPaymentsSince(day: Date): Payment[] {
    const today = utcToday();
    return this.payments
      .filter(payment => payment.date > day && payment.date <= today)
      .sort((a, b) => a.date.getTime() - b.date.getTime());
  }

  /**
   * The payments the loan's rate is solved from, and that rate: the EMI schedule
   * if it repays the principal, else the EMIs with the manual payments, else the
   * EMIs with no rate.
   */
  private getRateBasis(): { rate: number | undefined; schedule: Payment[] } {
    const statement = this.getStatement();
    if (statement) return { rate: statement.rate, schedule: this.getPaymentsAfter(statement) };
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
   * The annual rate (percent) at which walking `schedule` ends at exactly zero.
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

  /** What is still to be paid, from the last payment on: one that was missed or paid twice counts as it was. */
  private getPaymentsToCome(statement: Statement): Payment[] {
    const since = this.getPaymentsSince(statement.date);
    return this.getPaymentsAfter({
      date: since[since.length - 1]?.date ?? statement.date, // what is owed holds no interest since then
      balance: this.getOutstandingPrincipal(),
      rate: statement.rate,
    });
  }

  /** The payments made since the statement, up to the one that repaid the loan: an EMI can run on after that. */
  private getRepaymentsSince({ date, balance, rate }: Statement): Payment[] {
    const made: Payment[] = [];
    for (const payment of this.getPaymentsSince(date)) {
      if (toCents(balanceAfter(balance, date, rate, made)) <= 0) break;
      made.push(payment);
    }
    return made;
  }

  /**
   * Every payment after a day until the loan is repaid, the last one only what is left. The EMIs that end last
   * go on for as long as that takes, whatever their end date: after a prepayment few people correct it.
   * EMIs that would never repay the loan stay as they were entered.
   */
  private getPaymentsAfter({ date, balance, rate }: Statement): Payment[] {
    const entered = this.getEnteredPayments().filter(payment => payment.date > date);
    const endOf = (emi: EMI) => emi.endDate?.getTime() ?? Infinity;
    const lastEnd = Math.max(...this.emis.map(endOf));
    const lasting = this.emis.filter(emi => endOf(emi) === lastEnd);
    const others = entered.filter(payment => !lasting.some(emi => emi.id === payment.emiId));

    const growth = 1 + rate / 100;
    const end = addUtcDays(date, LONGEST_YEARS * 366);
    const repaid: Payment[] = [];
    let owed = balance;
    let from = date;
    /** Whether something is still owed after it. */
    const pay = (payment: Payment): boolean => {
      const days = (payment.date.getTime() - from.getTime()) / MS_PER_DAY;
      owed *= Math.pow(growth, days / 365);
      const amount = Math.min(payment.amount, toCents(owed));
      if (amount > 0) repaid.push(new Payment({ ...payment, amount }));
      owed -= amount;
      from = payment.date;
      return toCents(owed) > 0;
    };

    if (toCents(owed) <= 0) return [];
    const step = (emi: EMI, day: Date) =>
      stepByFrequency(day, emi.frequency, emi.startDate.getUTCDate());
    const nexts = lasting.map(emi => {
      let day = emi.startDate;
      while (day <= date) day = step(emi, day);
      return { emi, day };
    });
    while (nexts.length > 0) {
      const next = nexts.reduce((first, other) => (other.day < first.day ? other : first));
      if (next.day > end) break;
      while (others.length > 0 && others[0].date <= next.day) {
        if (!pay(others.shift()!)) return repaid;
      }
      const { id: emiId, loanId, amount } = next.emi;
      const emi = { id: undefined, loanId, emiId, amount, date: next.day, description: 'EMI' };
      if (!pay(new Payment(emi))) return repaid;
      next.day = step(next.emi, next.day);
    }
    return entered;
  }

  /** Whether the whole cost is known: what is scheduled repays the loan, and what was paid before the statement is here. */
  public hasTotalInterest(): boolean {
    const statement = this.getStatement();
    if (!statement) return this.hasInterestRate();
    const { date, balance, rate } = statement;
    const paidBefore = this.payments
      .filter(payment => payment.date <= date)
      .reduce((sum, payment) => sum + payment.amount, 0);
    // They can't have repaid more principal than they were.
    if (paidBefore < this.principalAmount - balance) return false;
    return toCents(balanceAfter(balance, date, rate, this.getPaymentsAfter(statement))) <= 0;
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
   * With a statement the rows begin after it, and run until the loan is repaid.
   *
   * Without such a rate (the schedule does not yet repay the principal) every
   * instalment is all principal and the balance left over is what is not
   * scheduled yet.
   */
  public getAmortisation(): AmortisationRow[] {
    const { rate, schedule } = this.getRateBasis();
    const growth = 1 + (rate ?? 0) / 100;
    const statement = this.getStatement();
    let balance = statement?.balance ?? this.principalAmount;
    let from = (statement?.date ?? this.startDate).getTime();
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
    if (!this.hasTotalInterest() || this.getScheduledTotal() < this.principalAmount) return 0;
    const repaid = this.getScheduledPayments().reduce(
      (sum, payment) => sum + this.inPrimary(payment.amount, payment.date, converter),
      0
    );
    return repaid - this.inPrimary(this.principalAmount, this.startDate, converter);
  }

  public isFullyPaid(): boolean {
    return (
      (this.getStatement() ? this.getOutstandingPrincipal() : this.getOutstandingAmount()) <= 0
    );
  }

  public getNextPaymentDate(): Date | undefined {
    // A payment due today is still pending (`>=`, not a comparison with `new Date()`).
    const dates = this.emis
      .map(schedule => schedule.getNextOccurrenceOnOrAfter())
      .filter((date): date is Date => date != null);
    return dates.length > 0 ? new Date(Math.min(...dates.map(date => date.getTime()))) : undefined;
  }

  /** Instalments due before today that no payment has been generated for. */
  public getOverduePaymentsCount(): number {
    const yesterday = addUtcDays(utcToday(), -1);
    return this.emis.flatMap(schedule => schedule.getPendingOccurrences(yesterday)).length;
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
    const statement = this.getStatement();
    if (!statement) return this.getEnteredPayments();
    // What was really paid, not what was due: a missed instalment is in the statement's balance, so it is paid later.
    return this.payments
      .filter(payment => payment.date <= statement.date)
      .concat(this.getRepaymentsSince(statement), this.getPaymentsToCome(statement));
  }

  private getEnteredPayments(): Payment[] {
    const manualPayments = this.payments.filter(payment => payment.emiId == null);
    const emiPayments = this.emis.flatMap(emi => emi.getAllOccurrences());
    return manualPayments.concat(emiPayments).sort((a, b) => a.date.getTime() - b.date.getTime());
  }
}

function validateStatement(loan: ILoan, issues: ValidationIssue[]): void {
  const { statementDate: date, statementBalance: balance, statementRate: rate, startDate } = loan;
  if (date == null && balance == null && rate == null) return;
  const need = (ok: boolean, field: string, message: string) => {
    if (!ok) issues.push({ field, message });
  };
  const isFrom = (value: unknown, least: number, most: number) =>
    typeof value === 'number' && value >= least && value <= most;
  need(
    isUsableDate(date) && date <= utcToday() && (!isUsableDate(startDate) || date >= startDate),
    'statementDate',
    'The day of the statement, from the start of the loan until today'
  );
  need(
    isFrom(balance, 0, Number.MAX_SAFE_INTEGER),
    'statementBalance',
    'The principal outstanding on it; 0 if repaid'
  );
  need(isFrom(rate, 0, 100), 'statementRate', 'The yearly rate on it, in percent');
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
  validateStatement(loan, issues);

  return issues;
}
