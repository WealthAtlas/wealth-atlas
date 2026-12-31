import 'fake-indexeddb/auto';
import { beforeEach, expect, it, vi } from 'vitest';

const stored = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
  removeItem: (key: string) => void stored.delete(key),
});
import { answerTo, ask } from '@/platform/Claude';
import { ALL_TABLES, db } from '@/platform/database';
import type { Asset } from '@/features/wealth/Asset';
import { holdingCheck as service } from '@/features/wealth/HoldingCheck';
import { Goal } from '@/features/wealth/Goal';
import { goalCheck } from '@/features/wealth/GoalCheck';
import { reviewCheck } from '@/features/wealth/ReviewCheck';
import { loanCheck } from '@/features/loan/LoanCheck';

vi.mock('@/platform/Claude', () => ({ ask: vi.fn(), answerTo: vi.fn() }));

const asset = { id: 1, name: 'A Fund', isin: 'INF1', assetClass: 'Equity' } as Asset;
const answer = {
  verdict: 'good',
  summary: 'Nothing changed',
  sources: [{ title: 'Notice', url: 'https://example.com' }],
};

beforeEach(async () => {
  stored.clear();
  await Promise.all(ALL_TABLES.map(table => table.clear()));
  await db.assets.add({ ...asset } as never);
  vi.mocked(ask).mockResolvedValue('job-1');
  vi.mocked(answerTo).mockResolvedValue(answer);
});

it('saves the answer on the asset and forgets the job', async () => {
  await service.check(asset);
  expect(await db.insights.toArray()).toMatchObject([
    { subjectId: 1, topic: 'check', tone: 'good' },
  ]);
  expect(stored.get('claudeChecks.asset')).toBe('{}');
  expect(service.getState().asking.size).toBe(0);
});

it('goes on after a reload with the job that was asked, without asking again', async () => {
  vi.mocked(ask).mockClear();
  stored.set('claudeChecks.asset', '{"1":{"job":"job-0","stamp":"INF1"}}');
  await service.resume();
  expect(ask).not.toHaveBeenCalled();
  expect(answerTo).toHaveBeenLastCalledWith('job-0');
  expect(await db.insights.count()).toBe(1);
});

it('saves nothing when another asset is there by then, and keeps the last insight on a failure', async () => {
  await service.check(asset);
  vi.mocked(answerTo).mockImplementationOnce(async () => {
    await db.assets.put({ ...asset, isin: 'INF2' } as never);
    return { ...answer, summary: 'Of the old asset' };
  });
  await expect(service.check(asset)).rejects.toThrow('changed or deleted');
  expect((await db.insights.toArray()).map(row => row.summary)).toEqual(['Nothing changed']);
  expect(service.getState().failures.get(1)).toContain('changed or deleted');
});

it('waits for the job that another tab asked, and leaves a newer one of it alone', async () => {
  vi.mocked(ask).mockClear();
  stored.set('claudeChecks.asset', '{"1":{"job":"job-0","stamp":"INF1"}}');
  vi.mocked(answerTo).mockImplementationOnce(async () => {
    stored.set('claudeChecks.asset', '{"1":{"job":"job-9","stamp":"INF1"}}');
    return answer;
  });
  await service.check(asset);
  expect(ask).not.toHaveBeenCalled();
  expect(stored.get('claudeChecks.asset')).toContain('job-9');
});

it('keeps the checks of two kinds with the same id apart', async () => {
  const loan = { id: 1, name: 'L', currency: 'INR', principalAmount: 1, startDate: new Date() };
  await db.loans.add(loan as never);
  stored.set('claudeChecks.loan', '{"1":{"job":"job-7","stamp":"L|INR"}}');
  vi.mocked(answerTo).mockResolvedValue({ ...answer, low: 8, high: 9 });
  await Promise.all([service.resume(), loanCheck.resume()]);
  expect(answerTo).toHaveBeenLastCalledWith('job-7');
  expect((await db.insights.toArray()).map(row => [row.subject, row.subjectId])).toEqual([
    ['loan', 1],
  ]);
});

it('saves on a goal whose stored name has spaces around it', async () => {
  const date = new Date('2035-06-01');
  const row = {
    id: 1,
    name: ' College ',
    currency: 'INR',
    maturityDate: date,
    inflationRate: 0.06,
  };
  await db.goals.add(row as never);
  vi.mocked(answerTo).mockResolvedValue({ ...answer, low: 8, high: 9 });
  await goalCheck.check(new Goal({ ...row, assetAllocations: [], createdAt: date } as never));
  expect(await db.insights.toArray()).toMatchObject([{ subject: 'goal', tone: 'watch' }]);
});

it('puts the review of an asset on the draft it was asked for, beside its check, and on no newer one', async () => {
  const createdAt = new Date('2026-12-31T10:00:00Z');
  const draft = {
    ...{ subject: 'asset', subjectId: 1, topic: 'review', tone: 'good', label: 'Keep' },
    ...{
      summary: 'Safe money.',
      blocks: [{ type: 'facts', items: [{ label: 'Group', value: 'Safe' }] }],
      sources: [],
      by: 'button',
      createdAt,
    },
  };
  await db.insights.add({ ...draft } as never);
  const waiting = `{"1":{"job":"job-5","stamp":"INF1|${createdAt.getTime()}"}}`;
  stored.set('claudeChecks.asset.review', waiting);
  await service.check(asset);
  await reviewCheck.resume();
  const rows = await db.insights.orderBy('id').toArray();
  expect(rows.map(({ topic }) => topic)).toEqual(['review', 'check']);
  expect(rows[0].summary).toBe('Safe money. Nothing changed');

  stored.set('claudeChecks.asset.review', waiting);
  await reviewCheck.resume();
  expect(reviewCheck.getState().failures.get(1)).toContain('changed or deleted');
});

it('says nothing and saves nothing when another tab took the answer first', async () => {
  stored.set('claudeChecks.asset', '{"1":{"job":"job-0","stamp":"INF1"}}');
  vi.mocked(answerTo).mockImplementationOnce(async () => {
    stored.set('claudeChecks.asset', '{}');
    return answer;
  });
  await service.resume();
  expect(await db.insights.count()).toBe(0);
  expect(service.getState().failures.size).toBe(0);
});
