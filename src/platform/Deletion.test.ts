import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL_TABLES, db } from './database';
import { AllocationRepository } from '@/features/wealth/AllocationRepository';
import { GoalRepository } from '@/features/wealth/GoalRepository';
import { EMIRepository } from '@/features/loan/EMIRepository';
import { PaymentRepository } from '@/features/loan/PaymentRepository';
import { SIPRepository } from '@/features/wealth/SIPRepository';
import type { IGoal } from '@/features/wealth/Goal';
import { Frequency } from '@/shared/Frequency';
import { AssetService } from '@/features/wealth/AssetService';
import { GoalService } from '@/features/wealth/GoalService';
import { LoanService } from '@/features/loan/LoanService';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });

const date = new Date('2026-01-01');
const goal = { name: 'G', targetAmount: 1, maturityDate: date, createdAt: date } as IGoal;
const schedule = { startDate: date, endDate: date, frequency: Frequency.MONTHLY };
const fail = () => Promise.reject(new Error('full'));

async function seed() {
  await db.assets.add({ id: 1, name: 'A' } as never);
  await db.sips.add({ ...schedule, id: 1, assetId: 1 } as never);
  await db.investments.add({ assetId: 1, sipId: 1, date } as never);
  await db.goals.add({ ...goal, id: 1 });
  await db.allocations.add({ id: 1, goalId: 1, assetId: 1, allocationPercentage: 50 });
  await db.insights.add({ subject: 'asset', subjectId: 1, topic: 'review' } as never);
  await db.loans.add({ id: 1, name: 'L', startDate: date } as never);
  await db.emis.add({ ...schedule, id: 1, loanId: 1 } as never);
  await db.payments.add({ loanId: 1, emiId: 1, date } as never);
}

const counts = () => Promise.all(ALL_TABLES.map(table => table.count()));

beforeEach(async () => {
  await Promise.all(ALL_TABLES.map(table => table.clear()));
  await seed();
});
afterEach(() => vi.restoreAllMocks());

describe('goal allocations of a deleted asset', () => {
  it('left by an older build are swept, the live ones kept', async () => {
    await db.allocations.add({ id: 2, goalId: 1, assetId: 99, allocationPercentage: 10 });
    await new AssetService().removeOrphanedAllocations();
    expect((await db.allocations.toArray()).map(a => a.id)).toEqual([1]);
  });

  it('are removed with the asset', async () => {
    await new AssetService().deleteAsset(1);
    expect(await db.allocations.count()).toBe(0);
    expect((await new GoalService().getAllGoals())[0].allocations).toEqual([]);
  });

  it('are skipped, not deleted, when already orphaned', async () => {
    await db.assets.delete(1);
    expect((await new GoalService().getAllGoals())[0].allocations).toEqual([]);
    expect(await db.allocations.count()).toBe(1);
  });
});

describe('insights of a deleted asset', () => {
  it('go with it, the others stay', async () => {
    await db.insights.add({ subject: 'asset', subjectId: 2, topic: 'review' } as never);
    await db.insights.add({ subject: 'portfolio', subjectId: 0, topic: 'review' } as never);
    await new AssetService().deleteAsset(1);
    expect((await db.insights.toArray()).map(row => row.subjectId)).toEqual([2, 0]);
  });
});

describe('insights of a deleted goal and loan', () => {
  it('go with it, those of an asset with the same id stay', async () => {
    await db.insights.add({ subject: 'goal', subjectId: 1, topic: 'check' } as never);
    await db.insights.add({ subject: 'loan', subjectId: 1, topic: 'check' } as never);
    await new GoalService().deleteGoal(1);
    expect((await db.insights.toArray()).map(row => row.subject)).toEqual(['asset', 'loan']);
    await new LoanService().deleteLoan(1);
    expect((await db.insights.toArray()).map(row => row.subject)).toEqual(['asset']);
  });
});

describe('multi-row writes are all or nothing', () => {
  it.each([
    ['deleteSIP', SIPRepository, 'delete', () => new AssetService().deleteSIP(1)],
    ['deleteAsset', SIPRepository, 'deleteByAssetId', () => new AssetService().deleteAsset(1)],
    [
      'deletePaymentSchedule',
      EMIRepository,
      'delete',
      () => new LoanService().deletePaymentSchedule(1),
    ],
    ['deleteLoan', PaymentRepository, 'deleteByLoanId', () => new LoanService().deleteLoan(1)],
    ['deleteGoal', GoalRepository, 'delete', () => new GoalService().deleteGoal(1)],
    [
      'createGoal',
      AllocationRepository,
      'create',
      () =>
        new GoalService().createGoal({ ...goal, id: undefined }, [{ assetId: 1, percentage: 1 }]),
    ],
    [
      'updateGoal',
      AllocationRepository,
      'create',
      () =>
        new GoalService().updateGoal(1, { ...goal, name: 'new' }, [{ assetId: 1, percentage: 1 }]),
    ],
    ['SIP conversion', SIPRepository, 'update', () => new AssetService().createSIPInvestments()],
    ['EMI conversion', EMIRepository, 'update', () => new LoanService().createEMIPayments()],
  ] as const)('%s', async (_name, repository, method, run) => {
    const before = await counts();
    vi.spyOn(
      repository.prototype as unknown as Record<string, () => Promise<unknown>>,
      method
    ).mockImplementation(fail);

    await expect(run()).rejects.toThrow('full');
    expect(await counts()).toEqual(before);
    expect((await db.goals.get(1))!.name).toBe('G');
  });
});
