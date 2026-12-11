import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { db } from './database';
import type { ISIP } from '@/features/wealth/SIP';
import type { IEMI } from '@/features/loan/EMI';
import { AssetService } from '@/features/wealth/AssetService';
import { LoanService } from '@/features/loan/LoanService';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });

const date = new Date('2026-01-01');

const monthly = {
  frequency: 'MONTHLY',
  startDate: new Date('2026-01-05'),
  endDate: new Date('2026-12-05'),
  lastGeneratedDate: new Date('2026-03-05'),
};

describe('editing a schedule', () => {
  it('applies a new SIP amount from the next instalment and keeps the past', async () => {
    const sip = { id: 1, assetId: 1, price: 5000, ...monthly } as ISIP;
    await db.sips.add(sip);
    await db.investments.add({ assetId: 1, sipId: 1, date, totalAmount: 5000 } as never);

    await new AssetService().updateSIP({ ...sip, price: 10000, lastGeneratedDate: undefined });

    expect((await db.investments.toArray()).map(row => row.totalAmount)).toEqual([5000]);
    const [old, next] = await db.sips.orderBy('id').toArray();
    expect(old).toMatchObject({ price: 5000, endDate: new Date('2026-03-05') });
    expect(next).toMatchObject({
      price: 10000,
      startDate: new Date('2026-04-05'),
      endDate: new Date('2026-12-05'),
    });
    expect(next.lastGeneratedDate).toBeUndefined();
  });

  it('edits in place when only the end date or name changes', async () => {
    const emi = { id: 1, loanId: 1, name: 'Home', amount: 100, ...monthly } as IEMI;
    await db.emis.add(emi);
    await db.payments.add({ loanId: 1, emiId: 1, date } as never);

    await new LoanService().updateEMI({
      ...emi,
      name: 'House',
      endDate: new Date('2026-06-05'),
      lastGeneratedDate: undefined,
    });

    expect(await db.payments.count()).toBe(1);
    expect(await db.emis.toArray()).toEqual([
      { ...emi, name: 'House', endDate: new Date('2026-06-05') },
    ]);
  });

  it('saves a new amount in place when no instalment is left for it', async () => {
    await db.emis.clear();
    const ended = {
      id: 3,
      loanId: 1,
      name: 'Done',
      amount: 100,
      ...monthly,
      endDate: new Date('2026-03-05'),
    } as IEMI;
    await db.emis.add(ended);

    await new LoanService().updateEMI({ ...ended, amount: 150, lastGeneratedDate: undefined });

    expect(await db.emis.toArray()).toEqual([{ ...ended, amount: 150 }]);
  });

  it('follows a moved start month on a yearly schedule', async () => {
    await db.emis.clear();
    const yearly = {
      id: 4,
      loanId: 1,
      name: 'Insurance',
      amount: 100,
      frequency: 'ANNUALLY',
      startDate: new Date('2025-03-05'),
      lastGeneratedDate: new Date('2026-03-05'),
    } as IEMI;
    await db.emis.add(yearly);

    await new LoanService().updateEMI({ ...yearly, startDate: new Date('2025-06-05') });

    expect((await db.emis.orderBy('id').last())?.startDate).toEqual(new Date('2026-06-05'));
  });

  it('does not charge a month twice when the day of the month moves', async () => {
    await db.emis.clear();
    const emi = { id: 5, loanId: 1, name: 'Car', amount: 100, ...monthly } as IEMI;
    await db.emis.add(emi);

    await new LoanService().updateEMI({ ...emi, startDate: new Date('2026-01-10') });

    expect((await db.emis.orderBy('id').last())?.startDate).toEqual(new Date('2026-04-10'));
  });

  it('changes nothing when the new schedule cannot be stored', async () => {
    await db.emis.clear();
    const emi = { id: 2, loanId: 1, name: 'Car', amount: 100, ...monthly } as IEMI;
    await db.emis.add(emi);

    // A function cannot be stored, so IndexedDB rejects the write.
    const broken = { ...emi, amount: 200, broken: () => {} };
    await expect(new LoanService().updateEMI(broken as IEMI)).rejects.toThrow();

    expect(await db.emis.toArray()).toEqual([emi]);
  });
});

describe('two tabs generating the same instalments', () => {
  it('writes each EMI payment once', async () => {
    await db.payments.clear();
    await db.emis.clear();
    const row = {
      id: 9,
      loanId: 1,
      name: 'EMI',
      amount: 100,
      frequency: 'MONTHLY',
      startDate: new Date('2026-01-05'),
      endDate: new Date('2026-03-05'),
    } as IEMI;
    await db.emis.add(row);
    const service = new LoanService();
    // Both tabs read the schedule before either has written.
    await Promise.all([service.createEMIPayments(), service.createEMIPayments()]);
    expect(await db.payments.where('emiId').equals(9).count()).toBe(3);
  });
});
