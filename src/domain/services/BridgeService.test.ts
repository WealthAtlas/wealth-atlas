import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const stored = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
  removeItem: (key: string) => void stored.delete(key),
  clear: () => stored.clear(),
});
import { ALL_TABLES, db } from '@/data/database';
import { getPendingChangeSince } from '@/data/sync/state';
import { InvestmentType } from '../entities/assets/Investment';
import { ValueModel } from '../entities/assets/ValueModel';
import { Currency } from '../entities/shared/Currency';
import { BridgeService, Operation } from './BridgeService';

const bridge = new BridgeService();

const expense = (data: Record<string, unknown> = {}): Operation => ({
  op: 'create',
  kind: 'expense',
  data: { amount: 250, currency: 'INR', date: '2026-03-15', category: 'Food', ...data },
});

const asset = {
  name: 'Fund',
  description: '',
  category: 'Mutual Fund',
  currency: Currency.INR,
  valueModel: ValueModel.MARKET_BASED,
  interestRate: undefined,
  maturityDate: undefined,
  maturityAmount: undefined,
  manualValue: 1000,
  manualValueUpdatedAt: new Date(),
  script: undefined,
  scriptValue: undefined,
  scriptValueUpdatedAt: undefined,
};

const transaction = {
  assetId: 1,
  type: InvestmentType.BUY,
  quantity: 1,
  totalAmount: 500,
  date: new Date('2026-01-01'),
};

beforeEach(async () => {
  await db.transaction('rw', ALL_TABLES, async () => {
    for (const table of ALL_TABLES) await table.clear();
  });
  stored.clear();
});

describe('reading', () => {
  it('lists expenses in a date range, dates as YYYY-MM-DD', async () => {
    await bridge.apply([expense({ date: '2026-01-15' }), expense()]);

    const result = await bridge.list({ kind: 'expense', from: '2026-03-01' });

    expect(result.total).toBe(1);
    expect(result.rows[0].date).toBe('2026-03-15');
  });

  it('never returns a value script', async () => {
    await db.assets.add({ ...asset, id: 1, script: 'x', scriptValue: 5 });

    const [row] = (await bridge.list({ kind: 'asset' })).rows;

    expect(Object.keys(row)).not.toEqual(expect.arrayContaining(['script']));
    expect(row).not.toHaveProperty('scriptValue');
    expect(row).not.toHaveProperty('scriptValueUpdatedAt');
    expect(row).toHaveProperty('value');
  });

  it('answers an overview', async () => {
    await db.assets.add({ ...asset, id: 1 });

    const overview = await bridge.overview();

    expect(overview).toHaveProperty('metrics.totalAssetValue', 1000);
  });
});

describe('writing', () => {
  it('preview reports the change and leaves no trace', async () => {
    const plan = await bridge.preview([expense()]);

    expect(plan.ok).toBe(true);
    expect(plan.changes).toMatchObject([{ table: 'expenses', type: 'created' }]);
    expect(await db.expenses.count()).toBe(0);
    expect(getPendingChangeSince()).toBeUndefined();
  });

  it('apply writes the batch and marks it for sync', async () => {
    const { AutoSyncService } = await import('@/data/sync/AutoSyncService');
    AutoSyncService.startListening();
    stored.set('sync.keyId', 'k');

    await bridge.apply([expense()]);

    expect(await db.expenses.count()).toBe(1);
    expect(getPendingChangeSince()).toBeDefined();
  });

  it('one invalid operation writes nothing', async () => {
    const plan = await bridge.apply([expense(), expense({ amount: -1 })]);

    expect(plan.ok).toBe(false);
    expect(plan.issues[0].index).toBe(1);
    expect(await db.expenses.count()).toBe(0);
  });

  it.each(['2026-02-30', '04/12/2026'])('refuses the date %s', async date => {
    const plan = await bridge.apply([expense({ date })]);

    expect(plan.ok).toBe(false);
    expect(await db.expenses.count()).toBe(0);
  });

  it('links a new asset to its transactions by ref', async () => {
    const plan = await bridge.apply([
      {
        op: 'create',
        kind: 'asset',
        ref: 'a',
        data: { name: 'Gold', category: 'Gold', currency: 'INR', valueModel: 'MARKET_BASED' },
      },
      {
        op: 'create',
        kind: 'transaction',
        data: { assetId: '$a', type: InvestmentType.BUY, totalAmount: 100, date: '2026-01-01' },
      },
    ]);

    expect(plan.issues).toEqual([]);
    const [saved] = await db.assets.toArray();
    expect((await db.investments.toArray())[0].assetId).toBe(saved.id);
  });

  it('shows what a delete cascades to', async () => {
    await db.assets.add({ ...asset, id: 1 });
    await db.investments.add({ ...transaction, id: 1 });

    const plan = await bridge.preview([{ op: 'delete', kind: 'asset', id: 1 }]);

    expect(plan.changes.filter(change => change.type === 'deleted')).toHaveLength(2);
    expect(await db.investments.count()).toBe(1);
  });

  it('refuses a script field', async () => {
    await db.assets.add({ ...asset, id: 1 });

    const plan = await bridge.apply([
      { op: 'update', kind: 'asset', id: 1, data: { script: 'alert(1)' } },
    ]);

    expect(plan.ok).toBe(false);
    expect((await db.assets.get(1))?.script).toBeUndefined();
  });

  it('refuses a stale fingerprint', async () => {
    await db.assets.add({ ...asset, id: 1 });
    const rename: Operation = { op: 'update', kind: 'asset', id: 1, data: { name: 'Mine' } };
    const { fingerprint } = await bridge.preview([rename]);
    await db.assets.update(1, { name: 'Newer' });

    const plan = await bridge.apply([rename], fingerprint);

    expect(plan.ok).toBe(false);
    expect((await db.assets.get(1))?.name).toBe('Newer');
  });

  it('updates an asset with a value script without running it inside the transaction', async () => {
    const fetched = vi.fn(async () => {
      throw new Error('offline');
    });
    vi.stubGlobal('fetch', fetched);
    await db.assets.add({
      ...asset,
      id: 1,
      script: 'async function getValue() { await fetch("x"); return 1 }',
    });

    const plan = await bridge.preview([
      { op: 'update', kind: 'asset', id: 1, data: { name: 'Renamed' } },
    ]);

    expect(plan.issues).toEqual([]);
    expect(fetched).not.toHaveBeenCalled();
  });

  it('flags a likely duplicate expense', async () => {
    await bridge.apply([expense()]);

    const plan = await bridge.preview([expense()]);

    expect(plan.duplicates).toMatchObject([{ index: 0 }]);
  });
});
