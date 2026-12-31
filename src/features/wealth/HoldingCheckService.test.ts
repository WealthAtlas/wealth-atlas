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
import type { Asset } from './Asset';
import { HoldingCheckService } from './HoldingCheckService';

vi.mock('@/platform/Claude', () => ({ ask: vi.fn(), answerTo: vi.fn() }));

const service = new HoldingCheckService();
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
  expect(stored.get('holdingChecks.pending')).toBe('{}');
  expect(service.getState().asking.size).toBe(0);
});

it('goes on after a reload with the job that was asked, without asking again', async () => {
  vi.mocked(ask).mockClear();
  stored.set('holdingChecks.pending', '{"1":{"job":"job-0","isin":"INF1"}}');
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
  stored.set('holdingChecks.pending', '{"1":{"job":"job-0","isin":"INF1"}}');
  vi.mocked(answerTo).mockImplementationOnce(async () => {
    stored.set('holdingChecks.pending', '{"1":{"job":"job-9","isin":"INF1"}}');
    return answer;
  });
  await service.check(asset);
  expect(ask).not.toHaveBeenCalled();
  expect(stored.get('holdingChecks.pending')).toContain('job-9');
});
