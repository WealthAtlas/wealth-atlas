import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Currency } from '@/shared/Currency';
import { Frequency } from '@/shared/Frequency';
import { ILoan, Loan, validateLoan } from './Loan';

/** A lender's own books, to check the app against: 50 lakh over 20 years at 8.5%, a twelfth of the rate charged each month. */
const PRINCIPAL = 5_000_000;
const TODAY = new Date('2026-12-31');
const STATEMENT = 66; // July 2026
const month = (n: number) => new Date(Date.UTC(2021, n, 1));
const emiFor = (balance: number, rate: number, months: number) => {
  const monthly = rate / 1200;
  return Math.round((balance * monthly) / (1 - (1 + monthly) ** -months));
};

interface Books {
  balance: number;
  rate: number;
  emi: number;
  prepaid: number;
}
/** `change` happens after the 24th instalment. */
function lender(change: (books: Books) => void) {
  const books: Books = {
    balance: PRINCIPAL,
    rate: 8.5,
    emi: emiFor(PRINCIPAL, 8.5, 240),
    prepaid: 0,
  };
  const runs: { amount: number; from: number; to: number }[] = [];
  let interest = 0;
  let owed = 0;
  let statement = 0;
  for (let n = 1; books.balance > 0.5; n++) {
    if (n === 25) {
      change(books);
      books.balance -= books.prepaid;
    }
    const charged = (books.balance * books.rate) / 1200;
    interest += charged;
    books.balance += charged - Math.min(books.emi, books.balance + charged);
    const run = runs[runs.length - 1];
    if (run?.amount === books.emi) run.to = n;
    else runs.push({ amount: books.emi, from: n, to: n });
    if (month(n) <= TODAY) owed = books.balance;
    if (n === STATEMENT) statement = books.balance;
  }
  return { ...books, runs, interest, owed, statement };
}

function appLoan(books: ReturnType<typeof lender>, runs = books.runs, withStatement = true): Loan {
  const payments: object[] = [];
  const emis = runs.map(({ amount, from, to }, index) => {
    for (let n = from; n <= to && month(n) <= TODAY; n++)
      payments.push({ loanId: 1, emiId: index + 1, date: month(n), amount });
    const dates = { startDate: month(from), endDate: month(to) };
    return { id: index + 1, loanId: 1, amount, frequency: Frequency.MONTHLY, ...dates };
  });
  if (books.prepaid) payments.push({ loanId: 1, date: month(24), amount: books.prepaid });
  return new Loan({
    ...{ id: 1, name: 'Home loan', description: '', currency: Currency.INR },
    ...{ principalAmount: PRINCIPAL, startDate: month(0), payments, emis },
    ...(withStatement && {
      ...{ statementDate: month(STATEMENT), statementBalance: books.statement },
      statementRate: books.rate,
    }),
  } as never);
}

beforeEach(() => void vi.useFakeTimers({ now: TODAY, toFake: ['Date'] }));
afterEach(() => void vi.useRealTimers());

const unchanged = lender(() => {});
const prepay = (books: Books) => void (books.prepaid = 1_000_000);
const reset = (rate: number) => (books: Books) => {
  books.rate = rate;
  books.emi = emiFor(books.balance, rate, 216);
};

describe('a loan with a statement', () => {
  it.each([
    ['nothing changed', unchanged, unchanged.runs],
    ['a prepayment, the EMI ends earlier', lender(prepay), undefined],
    ['a prepayment, the EMI left as it was entered', lender(prepay), unchanged.runs],
    [
      'a prepayment, the EMI lowered',
      lender(books => {
        prepay(books);
        books.emi = emiFor(books.balance - books.prepaid, books.rate, 216);
      }),
      undefined,
    ],
    ['a reset upwards', lender(reset(9.5)), undefined],
    ['a reset downwards', lender(reset(7.5)), undefined],
  ])('agrees with the books of the lender: %s', (_name, books, runs) => {
    const loan = appLoan(books, runs ?? books.runs);
    // Days against months: the owed within 0.05% of what was borrowed, the whole cost within 0.4%.
    const near = (actual: number, expected: number, share: number) =>
      expect(Math.abs(actual - expected)).toBeLessThan(PRINCIPAL * share);
    near(loan.getOutstandingPrincipal(), books.owed, 0.0005);
    near(loan.getInterestAmount(), books.interest, 0.004);
    near(loan.getOutstandingAmount(), PRINCIPAL + books.interest - loan.getPaidAmount(), 0.004);
    const schedule = loan.getAmortisation();
    expect(schedule[0].date).toEqual(month(STATEMENT + 1));
    expect(schedule[schedule.length - 1].balance).toBe(0);
    expect(loan.needsStatement()).toBe(false);
  });

  it('goes on counting payments after it, also a prepayment', () => {
    const loan = appLoan(unchanged);
    const extra = { id: undefined, loanId: 1, date: month(70), amount: 200_000, description: '' };
    const paid = new Loan({
      ...loan,
      payments: [...loan.payments, extra],
      emis: loan.emis,
    } as never);
    const less = loan.getOutstandingPrincipal() - paid.getOutstandingPrincipal();
    expect(less).toBeGreaterThan(200_000);
    expect(less).toBeLessThan(203_000);
    expect(paid.getInterestAmount()).toBeLessThan(loan.getInterestAmount());
    expect(paid.needsStatement()).toBe(false);
  });

  it('is repaid when it says so, and never claims a cost for an EMI below the interest', () => {
    const loan = appLoan(unchanged);
    const repaid = new Loan({ ...loan, statementBalance: 0 } as never);
    expect([repaid.isFullyPaid(), repaid.getOutstandingAmount()]).toEqual([true, 0]);
    const steep = new Loan({ ...loan, statementRate: 30 } as never);
    expect([steep.hasTotalInterest(), steep.getInterestAmount()]).toEqual([false, 0]);
    expect(steep.isFullyPaid()).toBe(false);
  });

  it('is asked for after a prepayment or a second EMI, and again when the EMI changes after it', () => {
    expect(appLoan(unchanged, undefined, false).needsStatement()).toBe(false);
    expect(appLoan(lender(prepay), undefined, false).needsStatement()).toBe(true);
    const books = lender(reset(9.5));
    expect(appLoan(books, undefined, false).needsStatement()).toBe(true);
    const old = new Loan({ ...appLoan(books), statementDate: month(20) } as never);
    expect(old.needsStatement()).toBe(true);
  });
});

describe('a statement where the records are not tidy', () => {
  const books = unchanged;
  const { emi } = books;
  const without = (loan: Loan, months: number[]) =>
    new Loan({
      ...loan,
      emis: loan.emis,
      payments: loan.payments.filter(row => !months.some(n => +month(n) === +row.date)),
    } as never);
  const paidAndToCome = (loan: Loan) =>
    loan.getPaidAmount() + loan.getOutstandingAmount() - PRINCIPAL;

  it('counts a missed instalment once, before or after the statement', () => {
    const loan = appLoan(books);
    expect(loan.getInterestAmount()).toBeCloseTo(paidAndToCome(loan), 0);
    // Not paid after it: the balance carries it, so the loan costs more in the end.
    const later = without(loan, [68, 69, 70]);
    expect(later.getInterestAmount()).toBeCloseTo(paidAndToCome(later), 0);
    expect(later.getInterestAmount() - loan.getInterestAmount()).toBeGreaterThan(2 * emi);
    const earlier = without(loan, [40, 41, 42]);
    expect(loan.getInterestAmount() - earlier.getInterestAmount()).toBeCloseTo(3 * emi, 0);
  });

  it('is repaid after the last EMI, but not when one was missed', () => {
    vi.setSystemTime(new Date('2041-03-15'));
    const rows = books.runs.map(run => ({ ...run, to: 240 }));
    const at = (n: number) => {
      const loan = appLoan(books, rows);
      const payments = Array.from({ length: 240 }, (_, index) => ({
        ...{ loanId: 1, emiId: 1, date: month(index + 1), amount: emi },
      })).filter((_, index) => index !== n);
      return new Loan({ ...loan, emis: loan.emis, payments } as never);
    };
    const all = at(-1);
    expect([all.isFullyPaid(), all.getOutstandingAmount(), all.needsStatement()]).toEqual([
      true,
      0,
      false,
    ]);
    const missed = at(200);
    expect([missed.isFullyPaid(), missed.needsStatement()]).toEqual([false, true]);
  });

  it('covers a new EMI that starts after it, when the old one had ended', () => {
    const reset = appLoan(lender(book => void ((book.rate = 9.5), (book.emi += 3000))));
    const on = (date: string) => new Loan({ ...reset, statementDate: new Date(date) } as never);
    expect(on('2023-01-16').needsStatement()).toBe(false); // the old one ended on the 1st
    expect(on('2022-12-16').needsStatement()).toBe(true);
  });

  it('claims no total interest without the payments before it', () => {
    const loan = appLoan(books);
    const recent = new Loan({
      ...loan,
      emis: loan.emis,
      payments: loan.payments.filter(row => row.date > month(STATEMENT)),
    } as never);
    expect([recent.hasTotalInterest(), recent.getInterestAmount()]).toEqual([false, 0]);
    expect(recent.getOutstandingAmount()).toBeCloseTo(loan.getOutstandingAmount(), 0);
  });

  it('goes on with both of two EMIs that have no end date', () => {
    const loan = appLoan(books);
    const half = (id: number, amount: number) => ({
      ...loan.emis[0],
      id,
      amount,
      endDate: undefined,
    });
    const two = new Loan({ ...loan, emis: [half(1, 22_000), half(2, emi - 22_000)] } as never);
    expect(two.getOutstandingAmount()).toBeCloseTo(loan.getOutstandingAmount(), 0);
  });
});

describe('validateLoan on a statement', () => {
  const base = {
    ...{ id: 1, name: 'L', description: '', principalAmount: 1000, currency: Currency.INR },
    startDate: month(0),
  } as ILoan;
  const full = { statementDate: month(5), statementBalance: 0, statementRate: 8.5 };
  it('takes all three or none', () => {
    expect(validateLoan(base)).toEqual([]);
    expect(validateLoan({ ...base, ...full })).toEqual([]);
    expect(validateLoan({ ...base, statementRate: 8.5 }).map(issue => issue.field)).toEqual([
      'statementDate',
      'statementBalance',
    ]);
  });
  it.each([
    ['before the loan', { statementDate: new Date('2020-01-01') }],
    ['in the future', { statementDate: new Date('2027-02-01') }],
    ['with a negative balance', { statementBalance: -1 }],
    ['with a rate that is no rate', { statementRate: NaN }],
  ])('refuses one %s', (_name, change) => {
    expect(validateLoan({ ...base, ...full, ...change })).toHaveLength(1);
  });
});
