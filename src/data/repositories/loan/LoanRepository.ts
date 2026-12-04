import { ILoan } from '../../../domain/entities/loans/Loan';
import { db } from '@/platform/database';

/**
 * Whether this row carries copies of its own payments/EMIs. `LoanFormContainer`
 * used to save a `Loan` entity, whose own `payments` and `emis` arrays landed in
 * the row — the same bug, and the same remedy, as `hasEmbeddedCollections` for
 * assets. A key test: empty arrays are dead weight too.
 */
export function hasEmbeddedLoanCollections(loan: ILoan): boolean {
  const row = loan as ILoan & Record<string, unknown>;
  return 'payments' in row || 'emis' in row;
}

export class LoanRepository {
  async create(loan: ILoan): Promise<ILoan> {
    const id = await db.loans.add(loan);
    return { ...loan, id };
  }

  async getAll(): Promise<ILoan[]> {
    return await db.loans.toArray();
  }

  async getById(id: number): Promise<ILoan | undefined> {
    return await db.loans.get(id);
  }

  async update(updates: ILoan): Promise<ILoan> {
    await db.loans.update(updates.id, updates);
    return { ...updates };
  }

  async clearEmbeddedCollections(id: number): Promise<void> {
    await db.loans.update(id, { payments: undefined, emis: undefined } as Partial<ILoan>);
  }

  async delete(id: number): Promise<void> {
    await db.loans.delete(id);
  }
}
