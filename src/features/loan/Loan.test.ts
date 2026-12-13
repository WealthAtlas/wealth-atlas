import { afterEach, describe, expect, it, vi } from 'vitest';
import { Currency } from '@/shared/Currency';
import { Frequency } from '@/shared/Frequency';
import { IEMI } from './EMI';
import { IPayment, validatePayment } from './Payment';
import { issueFor } from '@/shared/ValidationIssue';
import { ILoan, Loan, validateLoan } from './Loan';

const BASE: ILoan = {
  id: 1,
  name: 'Home Loan',
  description: '',
  principalAmount: 10000,
  currency: Currency.INR,
  startDate: new Date('2020-01-01'),
};

const emi = (overrides: Partial<IEMI> = {}): IEMI => ({
  id: 7,
  loanId: 1,
  name: 'Home EMI',
  amount: 1000,
  frequency: Frequency.MONTHLY,
  startDate: new Date('2020-01-01'),
  endDate: new Date('2020-12-01'),
  ...overrides,
});

const payment = (overrides: Partial<IPayment>): IPayment => ({
  id: undefined,
  loanId: 1,
  description: 'Home EMI',
  date: new Date('2020-01-01'),
  amount: 1000,
  ...overrides,
});

describe('Loan cost of borrowing', () => {
  // The bug this guards against: getIRR()/getTotalAmount() used to splice
  // already-materialized `payments` (which only exist up to however far the
  // scheduler has run) together with `getPendingOccurrences()` (which resumes
  // from that same generation state), so the figure quietly changed as more
  // instalments were auto-generated over time even though nothing about the
  // loan's terms did.
  it('totals the full EMI schedule the same way whether none, some, or all instalments have been materialized', () => {
    const noneGenerated = new Loan({ ...BASE, payments: [], emis: [emi()] });
    const someGenerated = new Loan({
      ...BASE,
      payments: [
        payment({ emiId: 7, date: new Date('2020-01-01') }),
        payment({ emiId: 7, date: new Date('2020-02-01') }),
        payment({ emiId: 7, date: new Date('2020-03-01') }),
      ],
      emis: [emi()],
    });

    // 12 monthly instalments of 1000, Jan through Dec inclusive.
    expect(noneGenerated.getTotalAmount()).toBe(12000);
    expect(someGenerated.getTotalAmount()).toBe(12000);
    expect(noneGenerated.getInterestAmount()).toBe(2000);
    expect(someGenerated.getInterestAmount()).toBe(2000);
    expect(someGenerated.getIRR()).toBeCloseTo(noneGenerated.getIRR(), 6);
  });

  it('still counts a payment recorded outside any EMI schedule', () => {
    const withPrepayment = new Loan({
      ...BASE,
      payments: [payment({ emiId: undefined, date: new Date('2020-06-15'), amount: 500 })],
      emis: [emi()],
    });

    // The schedule knows nothing about a manual prepayment, so it has to come
    // from the actual record rather than from `getAllOccurrences()`.
    expect(withPrepayment.getTotalAmount()).toBe(12500);
  });

  it('reports what has actually been paid separately from the full schedule', () => {
    const loan = new Loan({
      ...BASE,
      payments: [payment({ emiId: 7, date: new Date('2020-01-01') })],
      emis: [emi()],
    });

    expect(loan.getPaidAmount()).toBe(1000);
    expect(loan.getTotalAmount()).toBe(12000);
    expect(loan.getOutstandingAmount()).toBe(11000);
  });

  it('reports the rate the loan charges, however short its term', () => {
    // The standard EMI for 100,000 at 12% a year effective over 12 months.
    const loan = new Loan({
      ...BASE,
      principalAmount: 100000,
      payments: [],
      emis: [
        emi({
          amount: 8856.21,
          startDate: new Date('2020-02-01'),
          endDate: new Date('2021-01-01'),
        }),
      ],
    });

    expect(loan.getIRR()).toBeCloseTo(12, 0);
  });

  it('returns zero IRR when the schedule repays exactly the principal', () => {
    const loan = new Loan({
      ...BASE,
      payments: [],
      emis: [emi({ amount: 833.33, endDate: new Date('2020-12-01') })],
    });
    // 12 * 833.33 ~= 10000, so there's effectively no interest.
    expect(loan.getIRR()).toBeCloseTo(0, 0);
  });
});

describe('Loan without a complete schedule', () => {
  it('owes the whole principal when nothing is scheduled or paid', () => {
    const loan = new Loan({ ...BASE, payments: [], emis: [] });

    expect(loan.isFullyPaid()).toBe(false);
    expect(loan.getOutstandingAmount()).toBe(10000);
    expect(loan.getInterestAmount()).toBe(0);
    expect(loan.getIRR()).toBe(0);
  });

  it('counts manual payments against the principal', () => {
    const part = new Loan({ ...BASE, payments: [payment({ amount: 2500 })], emis: [] });
    const full = new Loan({ ...BASE, payments: [payment({ amount: 10000 })], emis: [] });

    expect(part.getOutstandingAmount()).toBe(7500);
    expect(part.isFullyPaid()).toBe(false);
    expect(full.isFullyPaid()).toBe(true);
  });
});

describe('Loan overdue instalments', () => {
  afterEach(() => vi.useRealTimers());

  const loanWith = (overrides: Partial<IEMI>) => {
    vi.useFakeTimers({ now: new Date('2026-03-15T23:30:00Z') });
    return new Loan({ ...BASE, payments: [], emis: [emi(overrides)] });
  };

  it('counts none for a schedule that has not started', () => {
    const loan = loanWith({ startDate: new Date('2026-04-01'), endDate: new Date('2027-03-01') });

    expect(loan.getOverduePaymentsCount()).toBe(0);
  });

  it('counts ungenerated instalments before today, not one due today', () => {
    const schedule = { startDate: new Date('2026-01-15'), endDate: new Date('2026-12-15') };

    expect(loanWith(schedule).getOverduePaymentsCount()).toBe(2);
    expect(
      loanWith({ ...schedule, lastGeneratedDate: new Date('2026-02-15') }).getOverduePaymentsCount()
    ).toBe(0);
  });

  it('stops at the end date of a finished schedule', () => {
    const loan = loanWith({ startDate: new Date('2025-01-01'), endDate: new Date('2025-03-01') });

    expect(loan.getOverduePaymentsCount()).toBe(3);
  });
});

describe('Loan outstanding principal', () => {
  // Textbook: 10,000 at 12% a year, repaid in two annual instalments of
  // 10000 × 0.12 / (1 − 1.12⁻²) = 5,916.98. After the first the balance is
  // 10000 × 1.12 − 5916.98 = 5,283.02. Years of 365 days, so no leap-day skew.
  const TEXTBOOK: ILoan = { ...BASE, startDate: new Date('2021-01-01') };
  const annualEmi = emi({
    amount: 5916.98,
    frequency: Frequency.ANNUALLY,
    startDate: new Date('2022-01-01'),
    endDate: new Date('2023-01-01'),
  });
  const firstInstalment = payment({ emiId: 7, date: new Date('2022-01-01'), amount: 5916.98 });

  it('splits each instalment into interest and principal at the loan rate', () => {
    const loan = new Loan({ ...TEXTBOOK, payments: [], emis: [annualEmi] });
    const [first, second] = loan.getAmortisation();
    expect(first.interest).toBeCloseTo(1200, 0);
    expect(first.principal).toBeCloseTo(4716.98, 0);
    expect(first.balance).toBeCloseTo(5283.02, 0);
    expect(second.interest).toBeCloseTo(633.96, 0);
    expect(second.balance).toBe(0);
  });

  it('treats every instalment as principal when the schedule does not repay the loan', () => {
    const short = emi({
      amount: 3000,
      frequency: Frequency.ANNUALLY,
      startDate: new Date('2022-01-01'),
      endDate: new Date('2023-01-01'),
    });
    const rows = new Loan({ ...TEXTBOOK, payments: [], emis: [short] }).getAmortisation();
    expect(rows.map(row => row.interest)).toEqual([0, 0]);
    expect(rows[1].balance).toBe(4000);
  });

  it('matches the textbook balance after one instalment', () => {
    const loan = new Loan({ ...TEXTBOOK, payments: [firstInstalment], emis: [annualEmi] });
    expect(loan.getOutstandingPrincipal()).toBeCloseTo(5283.02, 1);
  });

  it('excludes interest not yet charged, unlike the remaining repayments', () => {
    const loan = new Loan({ ...TEXTBOOK, payments: [firstInstalment], emis: [annualEmi] });
    expect(loan.getOutstandingAmount()).toBeCloseTo(5916.98, 2);
    expect(loan.getOutstandingPrincipal()).toBeLessThan(loan.getOutstandingAmount());
  });

  it('lowers the balance by a prepayment, rather than cancelling it out', () => {
    const loan = new Loan({
      ...TEXTBOOK,
      payments: [
        firstInstalment,
        payment({ emiId: undefined, date: new Date('2022-01-01'), amount: 2000 }),
      ],
      emis: [annualEmi],
    });
    expect(loan.getOutstandingPrincipal()).toBeCloseTo(3283.02, 1);
  });

  it('owes nothing once every instalment is paid', () => {
    const loan = new Loan({
      ...TEXTBOOK,
      payments: [
        firstInstalment,
        payment({ emiId: 7, date: new Date('2023-01-01'), amount: 5916.98 }),
      ],
      emis: [annualEmi],
    });
    expect(loan.getOutstandingPrincipal()).toBe(0);
  });

  it('owes principal minus payments when no schedule repays the principal', () => {
    const noSchedule = new Loan({
      ...BASE,
      payments: [payment({ emiId: undefined, amount: 3000 })],
      emis: [],
    });
    const shortSchedule = new Loan({
      ...BASE,
      payments: [payment({ emiId: 7, amount: 1000 })],
      emis: [emi({ endDate: new Date('2020-03-01') })],
    });
    expect(noSchedule.getOutstandingPrincipal()).toBe(7000);
    expect(shortSchedule.getOutstandingPrincipal()).toBe(9000);
  });

  // A prepayment that shortened the loan: 4,000 paid on day one leaves 6,000,
  // repaid in two annual EMIs at 12% of 6000 × 0.12 / (1 − 1.12⁻²) = 3,550.19.
  // The EMIs alone (7,100.38) never cover the 10,000, but with the prepayment
  // they repay it exactly, so interest still accrues on what is left.
  describe('when only the EMIs and prepayments together repay the loan', () => {
    const prepayment = payment({ emiId: undefined, date: new Date('2021-01-01'), amount: 4000 });
    const shortenedEmi = emi({
      amount: 3550.19,
      frequency: Frequency.ANNUALLY,
      startDate: new Date('2022-01-01'),
      endDate: new Date('2023-01-01'),
    });
    const loan = new Loan({
      ...TEXTBOOK,
      payments: [prepayment, payment({ emiId: 7, date: new Date('2022-01-01'), amount: 3550.19 })],
      emis: [shortenedEmi],
    });

    it('charges interest on the balance rather than writing it off', () => {
      // 6000 × 1.12 − 3550.19, not 10000 − 7550.19 = 2,449.81.
      expect(loan.getOutstandingPrincipal()).toBeCloseTo(3169.81, 1);
      expect(loan.isFullyPaid()).toBe(false);
    });

    it('gives the same balance whatever order the payments were entered in', () => {
      // Rows load in id order: a prepayment typed in after the EMIs were generated comes last.
      const reversed = new Loan({
        ...TEXTBOOK,
        payments: [
          payment({ emiId: 7, date: new Date('2022-01-01'), amount: 3550.19 }),
          prepayment,
        ],
        emis: [shortenedEmi],
      });
      expect(reversed.getOutstandingPrincipal()).toBeCloseTo(3169.81, 1);
    });

    it('lists the prepayment in the schedule so it still ends at zero', () => {
      const rows = loan.getAmortisation();
      expect(rows.map(row => row.payment)).toEqual([4000, 3550.19, 3550.19]);
      expect(rows[1].interest).toBeCloseTo(720, 0);
      expect(rows[2].balance).toBe(0);
    });
  });
});

describe('validateLoan', () => {
  const LOAN: ILoan = {
    id: undefined,
    name: 'Home Loan',
    description: '',
    principalAmount: 5_000_000,
    currency: Currency.INR,
    startDate: new Date('2022-06-01'),
  };

  it('accepts a well-formed loan', () => {
    expect(validateLoan(LOAN)).toEqual([]);
  });

  it('rejects a non-positive principal', () => {
    expect(
      issueFor(validateLoan({ ...LOAN, principalAmount: 0 }), 'principalAmount')
    ).toBeDefined();
  });

  it('rejects a missing name', () => {
    expect(issueFor(validateLoan({ ...LOAN, name: '' }), 'name')).toBeDefined();
  });
});

describe('validatePayment', () => {
  const PAYMENT: IPayment = {
    id: undefined,
    loanId: 3,
    description: 'EMI',
    date: new Date('2024-03-05'),
    amount: 42_000,
  };

  it('accepts a well-formed payment', () => {
    expect(validatePayment(PAYMENT)).toEqual([]);
  });

  it('requires an owning loan', () => {
    expect(issueFor(validatePayment({ ...PAYMENT, loanId: 0 }), 'loanId')).toBeDefined();
  });

  it('rejects a non-positive amount', () => {
    expect(issueFor(validatePayment({ ...PAYMENT, amount: -1 }), 'amount')).toBeDefined();
  });
});

describe('Loan.getNextPaymentDate for an EMI with no end date', () => {
  afterEach(() => vi.useRealTimers());

  it('returns the next instalment after today, not just one due today', () => {
    vi.useFakeTimers({ now: new Date('2026-03-15T10:00:00Z') });
    const openEnded = emi({
      startDate: new Date('2026-01-05'),
      endDate: undefined,
      lastGeneratedDate: new Date('2026-03-05'),
    });
    const loan = new Loan({ ...BASE, payments: [], emis: [openEnded] });
    expect(loan.getNextPaymentDate()).toEqual(new Date('2026-04-05'));
  });
});

describe('Loan.hasInterestRate', () => {
  it('is false until the schedule repays the loan, so no interest is claimed as zero', () => {
    expect(new Loan({ ...BASE, payments: [], emis: [] }).hasInterestRate()).toBe(false);
    expect(new Loan({ ...BASE, payments: [], emis: [emi()] }).hasInterestRate()).toBe(true);
  });
});
