import { utcDay } from '@/shared/DateUtils';
export enum InvestmentType {
  BUY = 'buy',
  SELL = 'sell',
  /** Gifted or inherited: money in at its value that day, but not money the user put in. */
  RECEIVED = 'received',
  /** Cash paid out to the user, gross (before tax): counts in the return, never in units, cost or value. */
  DIVIDEND = 'dividend',
}

export interface IInvestment {
  id: number | undefined;
  assetId: number;
  sipId?: number;
  type: InvestmentType;
  quantity: number | undefined;
  /**
   * Total value of the transaction (not a unit price), never negative: 0 only on a buy that adds
   * units for nothing (a split or bonus). Direction is carried by `type` alone — see
   * getSignedAmount/getSignedQuantity.
   */
  totalAmount: number;
  date: Date;
}

export class Investment implements IInvestment {
  public readonly id: number | undefined;
  public readonly assetId: number;
  public readonly sipId?: number;
  public readonly type: InvestmentType;
  public readonly totalAmount: number;
  public readonly date: Date;
  public readonly quantity: number | undefined;

  constructor(investment: IInvestment) {
    this.id = investment.id;
    this.totalAmount = investment.totalAmount;
    this.date = utcDay(investment.date);
    this.assetId = investment.assetId;
    this.quantity = investment.quantity;
    this.type = investment.type;
    this.sipId = investment.sipId;
  }

  public isSell(): boolean {
    return this.type === InvestmentType.SELL;
  }

  public isReceived(): boolean {
    return this.type === InvestmentType.RECEIVED;
  }

  public isDividend(): boolean {
    return this.type === InvestmentType.DIVIDEND;
  }

  /** Money put into the holding: negative for sells, 0 for a dividend, which leaves it as it was. */
  public getSignedAmount(): number {
    if (this.isDividend()) return 0;
    return this.isSell() ? -this.totalAmount : this.totalAmount;
  }

  /** The return calculation's flow: a dividend is money back to the user, like a sell. */
  public getCashFlow(): number {
    return this.isDividend() ? -this.totalAmount : this.getSignedAmount();
  }

  /** Quantity with direction applied: negative for sells. */
  public getSignedQuantity(): number {
    if (this.quantity === undefined || this.isDividend()) return 0;
    return this.isSell() ? -this.quantity : this.quantity;
  }

  public getTotalAmount(): number {
    return this.totalAmount;
  }

  public getUnitPrice(): number {
    return this.totalAmount / (this.quantity || 1);
  }
}

/**
 * The total a form fills in from a price per unit: fees are added to what a buy costs and taken
 * off what a sell brings in. Only the total is stored.
 */
export function totalFromUnitPrice(
  type: InvestmentType,
  unitPrice: number,
  quantity: number | undefined,
  fees: number
): number {
  // No units yet: fees alone are not a transaction, and 0 keeps the form unsavable.
  if (!quantity) return 0;
  const total = unitPrice * quantity + (type === InvestmentType.SELL ? -fees : fees);
  return Math.round(total * 100) / 100;
}

export interface TransactionSummary {
  buys: number;
  sells: number;
  receipts: number;
  /** Gross amount bought, before sells. */
  bought: number;
  /** Gross amount sold. */
  sold: number;
  /** Value of what was gifted or inherited, on the day it came. */
  received: number;
  dividends: number;
  dividendTotal: number;
}

export function summariseTransactions(investments: Investment[]): TransactionSummary {
  const summary: TransactionSummary = {
    buys: 0,
    sells: 0,
    receipts: 0,
    bought: 0,
    sold: 0,
    received: 0,
    dividends: 0,
    dividendTotal: 0,
  };
  for (const investment of investments) {
    if (investment.type === InvestmentType.BUY) {
      summary.buys++;
      summary.bought += investment.totalAmount;
    } else if (investment.isDividend()) {
      summary.dividends++;
      summary.dividendTotal += investment.totalAmount;
    } else if (investment.isReceived()) {
      summary.receipts++;
      summary.received += investment.totalAmount;
    } else {
      summary.sells++;
      summary.sold += investment.totalAmount;
    }
  }
  return summary;
}
