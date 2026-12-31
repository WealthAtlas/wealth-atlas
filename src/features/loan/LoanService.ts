import { withTransaction } from '@/platform/database';
import { InsightRepository } from '@/platform/InsightRepository';
import { EMIRepository } from './EMIRepository';
import { LoanRepository } from './LoanRepository';
import { PaymentRepository } from './PaymentRepository';
import { EMI, IEMI } from './EMI';
import { ILoan, Loan } from './Loan';
import { IPayment, Payment } from './Payment';
import { Currency } from '@/shared/Currency';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { processSchedules } from '@/platform/ScheduleProcessor';
import { planScheduleEdit } from '@/shared/AbstractSchedule';

/**
 * Totals across loans that may each be in a different currency, so every amount
 * converts to the primary currency before it is summed: outstanding at today's
 * rate, paid and interest at the rate of each payment's year.
 */
export interface LoanPortfolioTotals {
  totalOutstanding: number;
  totalPaid: number;
  totalInterestAmount: number;
  totalLoans: number;
  currency: Currency;
  /** Currencies with no rate, whose loans contributed 0 to the figures above. */
  unratedCurrencies: Currency[];
}

export function computeLoanPortfolioTotals(
  loans: Loan[],
  converter: CurrencyConverter
): LoanPortfolioTotals {
  return {
    totalOutstanding: loans.reduce(
      (sum, loan) => sum + converter.toBase(loan.getOutstandingPrincipal(), loan.currency),
      0
    ),
    totalPaid: loans.reduce((sum, loan) => sum + loan.getPaidAmount(converter), 0),
    totalInterestAmount: loans.reduce((sum, loan) => sum + loan.getInterestAmount(converter), 0),
    totalLoans: loans.length,
    currency: converter.getBaseCurrency(),
    unratedCurrencies: converter.getUnratedCurrencies(loans.map(loan => loan.currency)),
  };
}

export class LoanService {
  private readonly loanRepository: LoanRepository;
  private readonly emiRepository: EMIRepository;
  private readonly paymentRepository: PaymentRepository;
  private readonly insightRepository = new InsightRepository();

  constructor() {
    this.loanRepository = new LoanRepository();
    this.emiRepository = new EMIRepository();
    this.paymentRepository = new PaymentRepository();
  }

  async getLoans(): Promise<Loan[]> {
    return this.loanRepository.getAll().then(async loans => {
      return Promise.all(
        loans.map(async loan => {
          return this.toLoan(loan);
        })
      );
    });
  }

  /** Undefined once the loan is deleted: a link or URL can outlive it. */
  async findLoan(id: number): Promise<Loan | undefined> {
    const loan = await this.loanRepository.getById(id);
    return loan && this.toLoan(loan);
  }

  // Takes ILoan rather than Loan so non-UI callers can pass
  // plain data; a Loan instance still satisfies it.
  async createLoan(loan: ILoan): Promise<Loan> {
    return this.loanRepository.create(loan).then(createdLoan => {
      return this.toLoan(createdLoan);
    });
  }

  async updateLoan(loan: ILoan): Promise<Loan> {
    return this.loanRepository.update(loan).then(async updatedLoan => {
      return this.toLoan(updatedLoan);
    });
  }

  async deleteLoan(id: number): Promise<void> {
    await withTransaction(async () => {
      await this.loanRepository.delete(id);
      await this.emiRepository.deleteByLoanId(id);
      await this.paymentRepository.deleteByLoanId(id);
      await this.insightRepository.deleteBySubject('loan', id);
    });
  }

  async createPayment(payment: IPayment): Promise<Payment> {
    return this.paymentRepository.create(payment);
  }

  async updatePayment(payment: IPayment): Promise<Payment> {
    return this.paymentRepository.update(payment);
  }

  async deletePayment(id: number): Promise<void> {
    await this.paymentRepository.delete(id);
  }

  async createEMI(emi: IEMI): Promise<EMI> {
    const createdSchedule = await this.emiRepository.create(emi);
    return new EMI(createdSchedule);
  }

  /** Applies from the next instalment on: see `planScheduleEdit`. */
  async updateEMI(emi: IEMI): Promise<EMI> {
    const saved = await withTransaction(async () => {
      const stored = await this.emiRepository.getById(emi.id!);
      if (!stored) throw new Error(`EMI ${emi.id} no longer exists`);
      const { update, add } = planScheduleEdit<IEMI>(new EMI(stored), emi, ['amount']);
      if (add) await this.emiRepository.create(add as IEMI);
      return this.emiRepository.update(update);
    });
    return new EMI(saved);
  }

  async deletePaymentSchedule(id: number): Promise<void> {
    await withTransaction(async () => {
      await this.paymentRepository.deleteByEMIId(id);
      await this.emiRepository.delete(id);
    });
  }

  async createEMIPayments(): Promise<void> {
    const schedules = (await this.emiRepository.getAll()).map(s => new EMI(s));
    const entries = schedules.map(emi => ({
      schedule: emi,
      occurrences: emi.getPendingOccurrences(new Date()),
    }));
    await processSchedules(
      entries,
      async emi => {
        const row = await this.emiRepository.getById(emi.id!);
        return row && new EMI(row);
      },
      payment => this.paymentRepository.create(payment),
      (emi, lastGeneratedDate) => this.emiRepository.update({ ...emi, lastGeneratedDate })
    );
  }

  private async toLoan(data: ILoan): Promise<Loan> {
    const payments = (await this.paymentRepository.getByLoanId(data.id!)).map(
      payment => new Payment(payment)
    );
    const emis = (await this.emiRepository.getByLoanId(data.id!)).map(
      schedule => new EMI(schedule)
    );
    return new Loan({
      ...data,
      payments,
      emis,
    });
  }
}
