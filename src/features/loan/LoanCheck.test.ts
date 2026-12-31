import { expect, it } from 'vitest';
import { Currency } from '@/shared/Currency';
import { Frequency } from '@/shared/Frequency';
import { currentRate, loanInsight, loanQuestion, quotedRate } from './LoanCheck';
import { Loan } from './Loan';

const now = new Date('2026-12-31T10:00:00Z');
const answer = {
  ...{ taken_as: 'Home loan', low: 8.25, high: 8.5, summary: 'S', advice: 'A' },
  sources: [{ title: 'A bank', url: 'https://example.com/a' }],
};

/** 50 lakh over 20 years at 8.5% as a bank quotes it: 43,391 a month. */
const loan = new Loan({
  ...{ id: 2, name: 'Home loan', description: 'Flat 4', currency: Currency.INR },
  ...{ principalAmount: 5_000_000, startDate: new Date('2026-01-01'), payments: [] },
  emis: [
    {
      ...{ id: 1, loanId: 2, amount: 43_391, frequency: Frequency.MONTHLY },
      ...{ startDate: new Date('2026-02-01'), endDate: new Date('2046-01-01') },
    } as never,
  ],
});

it('compares the rate as lenders quote it, not the yearly one that is higher', () => {
  expect(loan.getIRR()).toBeCloseTo(8.84, 1);
  expect(quotedRate(loan.getIRR())).toBeCloseTo(8.5, 1);
  expect(loanInsight(answer, 2, now, loan)).toMatchObject({ tone: 'good', label: 'In line' });
});

it('asks for a look only above the range', () => {
  const at = (low: number, high: number) =>
    loanInsight({ ...answer, low, high }, 2, now, loan).label;
  expect([at(7, 7.5), at(9, 10)]).toEqual(['Above market', 'Below market']);
});

it('names the loan, never an amount or its rate', () => {
  expect(loanQuestion(loan, now).prompt).toBe(
    'Loan: Home loan. Currency: INR. About 19 years left. Today: 2026-12-31.'
  );
});

it.each([
  ['a prepayment', { payments: [{ id: 1, loanId: 2, amount: 1_000_000, date: now }] }],
  ['a second EMI, as after a reset', { emis: [...loan.emis, loan.emis[0]] }],
  ['no EMI left', { emis: [] }],
])('shows the range but no verdict after %s', (_name, change) => {
  const changed = new Loan({ ...loan, ...change } as never);
  expect(currentRate(changed)).toBeUndefined();
  const insight = loanInsight(answer, 2, now, changed);
  expect(insight).toMatchObject({ tone: 'unknown', label: 'No verdict' });
  expect(insight.summary).toContain('8.25% to 8.50%');
  expect(insight.summary.length).toBeLessThanOrEqual(200);
});

it('compares the rate of the statement, whatever the EMIs suggest', () => {
  const statement = { statementDate: now, statementBalance: 4_000_000, statementRate: 9 };
  const prepaid = { payments: [{ id: 1, loanId: 2, amount: 1_000_000, date: now }] };
  const checked = new Loan({ ...loan, ...prepaid, ...statement } as never);
  expect(loanInsight(answer, 2, now, checked)).toMatchObject({ label: 'Above market' });
});
