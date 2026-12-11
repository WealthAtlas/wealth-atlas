import { addUtcYears } from './DateUtils';
import { Logger } from './Logger';

export interface Transaction {
  date: Date;
  amount: number;
}

export class IRRCalculator {
  private static _instance: IRRCalculator = new IRRCalculator();

  private constructor() {}

  static getInstance(): IRRCalculator {
    return IRRCalculator._instance;
  }

  public calculateIRR({
    transactions,
    value,
    valueUpdatedOn,
    wholeFirstYear,
  }: {
    transactions: Transaction[];
    value: number;
    valueUpdatedOn: Date;
    /** By default on for a holding under a year old: its answer is then the plain return. */
    wholeFirstYear?: boolean;
  }): number {
    if (!transactions.length) return 0.0;
    if (value === 0) return 0.0;

    transactions = [...transactions].sort((a, b) => a.date.getTime() - b.date.getTime());

    const totalPayment = this.calculateTotalPayment(transactions);

    if (totalPayment === 0) return 0.0;
    if (value - totalPayment === 0) return 0.0;

    const young = wholeFirstYear ?? addUtcYears(transactions[0].date, 1) > valueUpdatedOn;

    // Bisection between a near-total loss and a rate high enough to overshoot.
    // The old stepping search stopped after 1000 tries without checking it had
    // converged (it hadn't, once a holding had a sell) and clamped to ±100%.
    const gap = (rate: number) =>
      this.calculateFutureValueOnIRR(transactions, rate, valueUpdatedOn, young) - value;
    let low = -99.99;
    let high = 100;
    while (Math.sign(gap(high)) === Math.sign(gap(low)) && high < 1e7) high *= 10;
    if (Math.sign(gap(high)) === Math.sign(gap(low))) {
      Logger.warn('No IRR fits these cash flows and value');
      return 0.0;
    }
    for (let i = 0; i < 200 && high - low > 1e-9; i++) {
      const mid = (low + high) / 2;
      if (Math.sign(gap(mid)) === Math.sign(gap(low))) low = mid;
      else high = mid;
    }
    // The end whose growth reaches the value, so growing the flows at it never lands a
    // fraction short (a goal met exactly would otherwise read as short by 0.000003).
    return gap(high) >= 0 ? high : low;
  }

  /**
   * `wholeFirstYear` counts any flow under a year away as exactly one year, so a young holding's
   * rate is not annualised. Never for a contractual rate: a day-old deposit has earned a day.
   */
  public calculateFutureValueOnIRR(
    payments: Transaction[],
    irr: number,
    futureDate: Date,
    wholeFirstYear: boolean = false
  ): number {
    let futureValue = 0;
    for (const payment of payments) {
      let years = (payment.date.getTime() - futureDate.getTime()) / (1000 * 60 * 60 * 24 * 365);
      if (wholeFirstYear && Math.abs(years) < 1) years = Math.sign(years);
      futureValue += payment.amount / Math.pow(1 + irr / 100, years);
    }
    if (isNaN(futureValue)) return 0.0;
    if (!isFinite(futureValue)) return 0.0;
    return futureValue;
  }

  private calculateTotalPayment(transactions: Transaction[]): number {
    return transactions.reduce((sum, p) => sum + p.amount, 0);
  }
}
