import { describe, expect, it } from 'vitest';
import { IEMI } from './EMI';
import { ILoan, Loan } from './Loan';
import { IPayment } from './Payment';
import { Currency } from '@/shared/Currency';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { Frequency } from '@/shared/Frequency';
import { computeLoanPortfolioTotals } from './LoanService';

const USD_RATE = 88;

function converter(rates: Partial<Record<Currency, number>> = {}): CurrencyConverter {
  return new CurrencyConverter(
    Currency.INR,
    new Map(Object.entries(rates) as [Currency, number][])
  );
}

/**
 * A loan whose totals are stable over time: the schedule starts and ends in the
 * past, so the occurrences it projects never change as the suite runs.
 */
function loan(
  overrides: {
    currency?: Currency;
    principalAmount?: number;
    emiAmount?: number;
    payments?: IPayment[];
  } = {}
): Loan {
  const {
    currency = Currency.INR,
    principalAmount = 100000,
    emiAmount = 500,
    payments = [],
  } = overrides;

  const base: ILoan = {
    id: 1,
    name: 'Test Loan',
    description: '',
    principalAmount,
    currency,
    startDate: new Date('2020-01-01'),
  };
  const emi: IEMI = {
    id: 1,
    loanId: 1,
    name: 'EMI',
    amount: emiAmount,
    frequency: Frequency.MONTHLY,
    startDate: new Date('2020-01-01'),
    endDate: new Date('2020-04-01'),
    lastGeneratedDate: undefined,
  };
  return new Loan({ ...base, payments, emis: [emi] });
}

function payment(amount: number): IPayment {
  return {
    id: 1,
    loanId: 1,
    emiId: 1,
    date: new Date('2020-02-01'),
    amount,
    description: '',
  };
}

describe('computeLoanPortfolioTotals', () => {
  it('returns zeroed totals for no loans', () => {
    const totals = computeLoanPortfolioTotals([], converter());

    expect(totals.totalOutstanding).toBe(0);
    expect(totals.totalPaid).toBe(0);
    expect(totals.totalInterestAmount).toBe(0);
    expect(totals.totalLoans).toBe(0);
    expect(totals.unratedCurrencies).toEqual([]);
  });

  it('reports each loan total in the base currency', () => {
    const single = loan();
    const totals = computeLoanPortfolioTotals([single], converter());

    expect(totals.totalOutstanding).toBe(single.getOutstandingAmount());
    expect(totals.totalPaid).toBe(single.getPaidAmount());
    expect(totals.totalInterestAmount).toBe(single.getInterestAmount());
    expect(totals.currency).toBe(Currency.INR);
  });

  it('counts every loan', () => {
    const totals = computeLoanPortfolioTotals([loan(), loan()], converter());

    expect(totals.totalLoans).toBe(2);
  });

  it('sums payments made across loans', () => {
    const paid = loan({ payments: [payment(300)] });
    const totals = computeLoanPortfolioTotals([paid], converter());

    expect(totals.totalPaid).toBe(300);
  });

  it('converts a loan from its own currency before summing', () => {
    const usd = loan({ currency: Currency.USD });
    const totals = computeLoanPortfolioTotals([usd], converter({ [Currency.USD]: USD_RATE }));

    expect(totals.totalOutstanding).toBeCloseTo(usd.getOutstandingAmount() * USD_RATE, 1);
    expect(totals.unratedCurrencies).toEqual([]);
  });

  // A loan that converts to 0 quietly *inflates* net worth, so the missing rate
  // has to be reported rather than left to look like a paid-off loan.
  it('names currencies with no rate, whose loans counted as zero', () => {
    const totals = computeLoanPortfolioTotals([loan({ currency: Currency.USD })], converter());

    expect(totals.totalOutstanding).toBe(0);
    expect(totals.unratedCurrencies).toEqual([Currency.USD]);
  });
});

describe('loan totals at each payment year rate', () => {
  // A dollar was ₹70 in 2020 and ₹80 in 2022; ₹88 today.
  const yearly = new CurrencyConverter(
    Currency.INR,
    new Map([[Currency.USD, 88]]),
    Currency.INR,
    new Map([[Currency.USD, { '2020': 70, '2022': 80 }]])
  );
  const manual = (amount: number, iso: string): IPayment => ({
    id: undefined,
    loanId: 1,
    emiId: undefined,
    date: new Date(`${iso}T00:00:00Z`),
    amount,
    description: '',
  });
  const usdLoan = (payments: IPayment[]) =>
    new Loan({
      id: 1,
      name: 'USD loan',
      description: '',
      principalAmount: 1000,
      currency: Currency.USD,
      startDate: new Date('2020-01-01T00:00:00Z'),
      payments,
      emis: [],
    });

  it('converts each payment at its own year and the principal at the start year', () => {
    const repaid = usdLoan([manual(600, '2020-06-01'), manual(600, '2022-06-01')]);
    const totals = computeLoanPortfolioTotals([repaid], yearly);

    // 600 × 70 + 600 × 80
    expect(totals.totalPaid).toBeCloseTo(90000, 6);
    // ₹90,000 repaid − 1000 × 70 borrowed
    expect(totals.totalInterestAmount).toBeCloseTo(20000, 6);
    // Own currency is untouched.
    expect(repaid.getPaidAmount()).toBe(1200);
    expect(repaid.getInterestAmount()).toBe(200);
  });

  it('keeps no interest while the schedule does not repay the principal', () => {
    const short = usdLoan([manual(600, '2022-06-01')]);

    expect(short.getInterestAmount(yearly)).toBe(0);
  });

  it('leaves a primary-currency loan exactly as before', () => {
    const inr = loan({ payments: [payment(300)] });

    expect(inr.getPaidAmount(yearly)).toBe(inr.getPaidAmount());
    expect(inr.getInterestAmount(yearly)).toBe(inr.getInterestAmount());
  });
});
