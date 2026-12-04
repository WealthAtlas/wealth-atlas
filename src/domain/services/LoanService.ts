import { withTransaction } from '@/data/database';
import { EMIRepository } from '@/data/repositories/loan/EMIRepository';
import {
  hasEmbeddedLoanCollections,
  LoanRepository,
} from '@/data/repositories/loan/LoanRepository';
import { PaymentRepository } from '@/data/repositories/loan/PaymentRepository';
import { EMI, IEMI } from '../entities/loans/EMI';
import { ILoan, Loan } from '../entities/loans/Loan';
import { IPayment, Payment } from '../entities/loans/Payment';
import { Currency } from '../entities/shared/Currency';
import { CurrencyConverter } from '../entities/shared/CurrencyConverter';
import { processSchedules } from '../utils/ScheduleProcessor';

/**
 * Totals across loans that may each be in a different currency, so every amount
 * converts to the base currency before it is summed.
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
    totalPaid: loans.reduce(
      (sum, loan) => sum + converter.toBase(loan.getPaidAmount(), loan.currency),
      0
    ),
    totalInterestAmount: loans.reduce(
      (sum, loan) => sum + converter.toBase(loan.getInterestAmount(), loan.currency),
      0
    ),
    totalLoans: loans.length,
    currency: converter.getBaseCurrency(),
    unratedCurrencies: converter.getUnratedCurrencies(loans.map(loan => loan.currency)),
  };
}

export class LoanService {
  private readonly loanRepository: LoanRepository;
  private readonly emiRepository: EMIRepository;
  private readonly paymentRepository: PaymentRepository;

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

  async getLoan(id: number): Promise<Loan> {
    return this.loanRepository.getById(id).then(async loan => {
      return this.toLoan(loan);
    });
  }

  /** Like `getLoan`, for a reference that may outlive its loan (a link, a URL). */
  async findLoan(id: number): Promise<Loan | undefined> {
    const loan = await this.loanRepository.getById(id);
    return loan && this.toLoan(loan);
  }

  // Takes ILoan rather than Loan so non-UI callers (the AI importer) can pass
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

  async updateEMI(emi: IEMI): Promise<EMI> {
    // One transaction: a failed update must not leave the generated rows deleted.
    const updatedSchedule = await withTransaction(async () => {
      await this.paymentRepository.deleteByEMIId(emi.id!);
      return this.emiRepository.update(emi);
    });
    return new EMI(updatedSchedule);
  }

  async getPaymentSchedulesByLoan(loanId: number): Promise<EMI[]> {
    const schedules = await this.emiRepository.findByLoanId(loanId);
    return schedules.map(schedule => new EMI(schedule));
  }

  async getPaymentsByLoan(loanId: number): Promise<Payment[]> {
    return (await this.paymentRepository.getByLoanId(loanId)).map(payment => new Payment(payment));
  }

  async deletePaymentSchedule(id: number): Promise<void> {
    await withTransaction(async () => {
      await this.paymentRepository.deleteByEMIId(id);
      await this.emiRepository.delete(id);
    });
  }

  /**
   * Clears the payment/EMI copies a past form save left inside loan rows. A
   * startup sweep rather than a schema upgrade for the reasons given on
   * `AssetService.pruneEmbeddedCollections`; the caller suppresses scheduling.
   */
  async pruneEmbeddedCollections(): Promise<void> {
    const embedded = (await this.loanRepository.getAll()).filter(hasEmbeddedLoanCollections);
    for (const row of embedded) {
      if (row.id !== undefined) await this.loanRepository.clearEmbeddedCollections(row.id);
    }
  }

  async createEMIPayments(): Promise<void> {
    const schedules = (await this.emiRepository.getAll()).map(s => new EMI(s));
    const entries = schedules.map(emi => ({
      schedule: emi,
      occurrences: emi.getPendingOccurrences(new Date()),
    }));
    await processSchedules(
      entries,
      payment => this.paymentRepository.create(payment),
      (emi, lastGeneratedDate) => this.emiRepository.update({ ...emi, lastGeneratedDate })
    );
  }

  private async toLoan(data: ILoan): Promise<Loan> {
    const payments = (await this.paymentRepository.getByLoanId(data.id!)).map(
      payment => new Payment(payment)
    );
    const emis = (await this.emiRepository.findByLoanId(data.id!)).map(
      schedule => new EMI(schedule)
    );
    return new Loan({
      ...data,
      payments,
      emis,
    });
  }
}
