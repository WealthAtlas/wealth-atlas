import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const stored = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
  removeItem: (key: string) => void stored.delete(key),
  clear: () => stored.clear(),
});
import { ALL_TABLES, db } from '@/platform/database';
import { sync } from '@/platform/sync/client';
import { InvestmentType } from '@/features/wealth/Investment';
import { ValueModel } from '@/features/wealth/ValueModel';
import { Currency } from '@/shared/Currency';
import { defaultSettings } from '@/shared/Settings';
import { validateAsset } from '@/features/wealth/EntityValidators';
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
  assetClass: 'Equity',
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

  it('shows an asset script with saved secrets masked, and never the script value', async () => {
    await db.settings.put({
      ...defaultSettings(),
      secrets: { SHORT: 'abc123', LONG: 'abc123-extended' },
    });
    const script = "const a = 'abc123-extended', b = 'abc123', c = secrets.LONG;";
    await db.assets.add({ ...asset, id: 1, script, scriptValue: 5 });

    const [row] = (await bridge.list({ kind: 'asset' })).rows;

    expect(row.script).toBe("const a = '[LONG]', b = '[SHORT]', c = secrets.LONG;");
    expect(row).not.toHaveProperty('scriptValue');
    expect(row).not.toHaveProperty('scriptValueUpdatedAt');
    expect(row).toHaveProperty('value');

    const overview = await bridge.overview();
    expect(overview.secretNames).toEqual(['LONG', 'SHORT']);
    expect(JSON.stringify(overview)).not.toContain('abc123');
  });

  it('leaves secrets out of the backup it hands the relay', async () => {
    await db.settings.put({ ...defaultSettings(), secrets: { KEY: 'abc123' } });

    expect(await bridge.handle('backup', {})).not.toContain('abc123');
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
    expect(sync.status().pendingChangeSince).toBeUndefined();
  });

  it('apply writes the batch and marks it for sync', async () => {
    const { AutoSyncService } = await import('@/platform/sync/AutoSyncService');
    AutoSyncService.startListening();
    stored.set('sync.keyId', 'k');

    await bridge.apply([expense()]);

    expect(await db.expenses.count()).toBe(1);
    expect(sync.status().pendingChangeSince).toBeDefined();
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
        data: {
          name: 'Gold',
          assetClass: 'Gold',
          currency: 'INR',
          valueModel: 'MARKET_BASED',
        },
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

  it('refuses a script field unless script changes are switched on', async () => {
    await db.assets.add({ ...asset, id: 1 });

    const plan = await bridge.apply([
      { op: 'update', kind: 'asset', id: 1, data: { script: 'alert(1)' } },
    ]);

    expect(plan.ok).toBe(false);
    expect((await db.assets.get(1))?.script).toBeUndefined();
  });

  describe('with script changes switched on', () => {
    const writer = new BridgeService(() => true);
    const good = 'exports.getValue = async () => Number(secrets.KEY);';
    const update = (script: unknown): Operation => ({
      op: 'update',
      kind: 'asset',
      id: 1,
      data: { script },
    });

    beforeEach(async () => {
      await db.settings.put({ ...defaultSettings(), secrets: { KEY: '7' } });
      await db.assets.add({ ...asset, id: 1, script: 'old getValue', scriptValue: 5 });
    });

    it('writes a script, showing both sides and dropping the old value', async () => {
      const plan = await writer.preview([update(good)]);
      expect(plan.changes[0].before?.script).toBe('old getValue');
      expect(plan.changes[0].after?.script).toBe(good);

      expect((await writer.apply([update(good)])).ok).toBe(true);
      expect((await db.assets.get(1))?.script).toBe(good);
      // Run after the write, so the value is the new script's.
      await vi.waitFor(async () => expect((await db.assets.get(1))?.scriptValue).toBe(7));
    });

    it('refuses a masked key written back, and a script with no getValue', async () => {
      for (const script of ["exports.getValue = () => '[KEY]';", 'fetch("x")']) {
        expect((await writer.apply([update(script)])).ok).toBe(false);
      }
      expect((await db.assets.get(1))?.script).toBe('old getValue');
    });

    it('clears a script with null', async () => {
      expect((await writer.apply([update(null)])).ok).toBe(true);
      expect((await db.assets.get(1))?.script).toBeUndefined();
    });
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

const goal = (allocations: unknown): Operation => ({
  op: 'create',
  kind: 'goal',
  data: {
    name: 'House',
    targetAmount: 100,
    maturityDate: '2030-01-01',
    inflationRate: 0.06,
    currency: 'INR',
    allocations,
  },
});

async function seedGoal(): Promise<void> {
  await db.assets.add({ ...asset, id: 1 });
  await bridge.apply([goal([{ assetId: 1, percentage: 50 }])]);
}

describe('review findings', () => {
  it.each([999, '$typo'])('refuses an allocation to the unknown asset %s', async assetId => {
    const plan = await bridge.apply([goal([{ assetId, percentage: 50 }])]);

    expect(plan.ok).toBe(false);
    expect(await db.goals.count()).toBe(0);
  });

  it('shows an allocation change in the preview', async () => {
    await seedGoal();
    const [{ id }] = await db.goals.toArray();

    const plan = await bridge.preview([
      { op: 'update', kind: 'goal', id, data: { allocations: [{ assetId: 1, percentage: 20 }] } },
    ]);

    expect(plan.changes).toMatchObject([
      {
        table: 'goals',
        before: { allocations: [{ assetId: 1, percentage: 50 }] },
        after: { allocations: [{ assetId: 1, percentage: 20 }] },
      },
    ]);
  });

  it('shows that deleting an asset takes it out of goals', async () => {
    await seedGoal();

    const plan = await bridge.preview([{ op: 'delete', kind: 'asset', id: 1 }]);

    expect(plan.changes).toContainEqual(
      expect.objectContaining({ table: 'goals', type: 'updated' })
    );
  });

  it('marks an edit the user makes while a preview is running', async () => {
    const { AutoSyncService } = await import('@/platform/sync/AutoSyncService');
    AutoSyncService.startListening();
    stored.set('sync.keyId', 'k');

    const preview = bridge.preview([expense()]);
    const edit = db.loans.add({
      id: undefined,
      name: 'Car',
      description: '',
      principalAmount: 1,
      currency: Currency.INR,
      startDate: new Date('2026-01-01'),
    });
    await Promise.all([preview, edit]);

    expect(sync.status().pendingChangeSince).toBeDefined();
  });

  it('clearing a text field leaves empty text', async () => {
    await bridge.apply([expense({ description: 'lunch', isEssential: true })]);
    const [{ id }] = await db.expenses.toArray();

    await bridge.apply([
      { op: 'update', kind: 'expense', id, data: { description: null, isEssential: null } },
    ]);

    expect(await db.expenses.get(id!)).toMatchObject({ description: '', isEssential: false });
  });

  it('flags the same line twice within one batch', async () => {
    const plan = await bridge.preview([expense(), expense()]);

    expect(plan.duplicates).toEqual([{ index: 1, sameAs: 0 }]);
  });

  it('does not overwrite an edit that lands between the check and the write', async () => {
    await db.assets.add({ ...asset, id: 1 });
    const racing = new BridgeService();
    const preview = racing.preview.bind(racing);
    vi.spyOn(racing, 'preview').mockImplementationOnce(async operations => {
      const plan = await preview(operations);
      await db.assets.update(1, { name: 'Newer' });
      return plan;
    });

    const plan = await racing.apply([
      { op: 'update', kind: 'asset', id: 1, data: { name: 'Mine' } },
    ]);

    expect(plan.ok).toBe(false);
    expect((await db.assets.get(1))?.name).toBe('Newer');
  });

  it('the shared asset rules refuse an unknown valuation model', () => {
    expect(validateAsset({ ...asset, id: 1, valueModel: 'GUESS' as ValueModel })).toMatchObject([
      { field: 'valueModel' },
    ]);
  });
});

describe('target allocation', () => {
  const set = (targets: unknown): Operation => ({
    op: 'update',
    kind: 'targetAllocation',
    data: { targets },
  });

  it('replaces the whole set and shows nothing else from settings', async () => {
    const targets = [
      { category: 'Equity', targetPercent: 60 },
      { category: 'Debt', targetPercent: 40, bandPercent: 3 },
    ];

    const plan = await bridge.apply([set(targets)]);

    expect(plan.ok).toBe(true);
    expect(plan.changes[0].after).toEqual({ id: 1, targets });
    expect((await bridge.list({ kind: 'targetAllocation' })).rows).toEqual([{ id: 1, targets }]);
  });

  it('keeps the other settings', async () => {
    await db.settings.put({
      id: 1,
      baseCurrency: Currency.USD,
      currencies: [Currency.USD],
      targetAllocation: [],
    });

    await bridge.apply([set([{ category: 'Gold', targetPercent: 10 }])]);

    expect((await db.settings.get(1))?.baseCurrency).toBe(Currency.USD);
  });

  it.each<[string, Operation]>([
    ['over 100%', set([{ category: 'Equity', targetPercent: 130 }])],
    ['a class listed twice', set([{ category: 'Gold' }, { category: 'gold' }])],
    ['a percent as text', set([{ category: 'Equity', targetPercent: '60' }])],
    ['no list at all', set(undefined)],
    ['another setting', { op: 'update', kind: 'targetAllocation', data: { baseCurrency: 'USD' } }],
    ['a delete', { op: 'delete', kind: 'targetAllocation' }],
  ])('refuses %s', async (_, operation) => {
    await bridge.apply([set([{ category: 'Cash', targetPercent: 5 }])]);

    expect((await bridge.apply([operation])).ok).toBe(false);
    expect((await db.settings.get(1))?.targetAllocation).toEqual([
      { category: 'Cash', targetPercent: 5 },
    ]);
  });
});

describe('asset classes', () => {
  const classes = (...names: string[]): Operation => ({
    op: 'update',
    kind: 'targetAllocation',
    data: { targets: names.map(category => ({ category })) },
  });
  const move = (assetClass: string): Operation => ({
    op: 'update',
    kind: 'asset',
    id: 1,
    data: { assetClass },
  });

  beforeEach(async () => {
    await db.assets.add({ ...asset, id: 1 });
  });

  it('refuses an asset class that is not on the list, and takes it once added', async () => {
    expect((await bridge.apply([move('Pension')])).ok).toBe(false);
    expect((await bridge.apply([classes('Equity', 'Pension'), move('Pension')])).ok).toBe(true);
    expect((await db.assets.get(1))?.assetClass).toBe('Pension');
  });

  it('refuses to remove a class in use, and removes it once its assets have moved', async () => {
    expect((await bridge.apply([classes('Debt')])).ok).toBe(false);
    expect((await bridge.apply([move('Debt'), classes('Debt')])).ok).toBe(true);
  });
});

describe('yearly currency rates', () => {
  const set = (data: Record<string, unknown>): Operation => ({
    op: 'update',
    kind: 'currencyRates',
    data,
  });

  beforeEach(async () => {
    await db.settings.put({
      id: 1,
      baseCurrency: Currency.INR,
      currencies: [Currency.INR, Currency.GBP],
      targetAllocation: [],
    });
    await db.currencyRates.add({
      code: Currency.GBP,
      manualPerUnitInBase: 120,
      manualUpdatedAt: new Date('2026-01-01'),
      script: undefined,
      scriptPerUnitInBase: undefined,
      scriptUpdatedAt: undefined,
      byYear: { '2022': 99 },
    });
  });

  it('adds years to a currency, keeping the stored ones and its rate', async () => {
    const plan = await bridge.apply([set({ code: 'GBP', byYear: { '2023': 102.68 } })]);

    expect(plan.ok).toBe(true);
    expect(plan.changes).toHaveLength(1);
    const row = await db.currencyRates.where('code').equals('GBP').first();
    expect(row).toMatchObject({ manualPerUnitInBase: 120, byYear: { '2022': 99, '2023': 102.68 } });
    expect((await bridge.list({ kind: 'currencyRates' })).rows[0]).toMatchObject({
      code: 'GBP',
      byYear: { '2022': 99, '2023': 102.68 },
    });
  });

  it('reports the rate currency and the missing years in the overview', async () => {
    const overview = await bridge.overview();

    expect(overview.rateCurrency).toBe('INR');
    expect((overview.missingRateYears as Record<string, number[]>).GBP).not.toContain(2022);
  });

  it.each<[string, Operation]>([
    ['the rate currency', set({ code: 'INR', byYear: { '2023': 1 } })],
    ['a currency not configured', set({ code: 'USD', byYear: { '2023': 83 } })],
    ['a rate that is not positive', set({ code: 'GBP', byYear: { '2023': -1 } })],
    ['the current year', set({ code: 'GBP', byYear: { [new Date().getUTCFullYear()]: 120 } })],
    ['another field', set({ code: 'GBP', byYear: { '2023': 102 }, rate: 130 })],
    ['a delete', { op: 'delete', kind: 'currencyRates' }],
  ])('refuses %s', async (_, operation) => {
    expect((await bridge.apply([operation])).ok).toBe(false);
    expect((await db.currencyRates.where('code').equals('GBP').first())?.byYear).toEqual({
      '2022': 99,
    });
  });
});

describe('asset year-end values', () => {
  const thisYear = new Date().getUTCFullYear();
  const update = (yearEndValues: Record<string, number | null>): Operation => ({
    op: 'update',
    kind: 'asset',
    id: 1,
    data: { yearEndValues },
  });

  beforeEach(async () => {
    await db.assets.add({ ...asset, id: 1, yearEndValues: { '2023': 900 } });
    await db.investments.add({ ...transaction, date: new Date('2022-03-01'), id: undefined });
  });

  it('merges a year into the stored ones', async () => {
    expect((await bridge.apply([update({ '2024': 1000 })])).ok).toBe(true);
    expect((await db.assets.get(1))?.yearEndValues).toEqual({ '2023': 900, '2024': 1000 });
  });

  it('removes a year set to null', async () => {
    await bridge.apply([update({ '2023': null })]);
    expect((await db.assets.get(1))?.yearEndValues).toBeUndefined();
  });

  it('marks a removed year for sync, and an empty save over nothing as no change', async () => {
    const { AutoSyncService } = await import('@/platform/sync/AutoSyncService');
    AutoSyncService.startListening();
    stored.set('sync.keyId', 'k');

    await bridge.apply([update({ '2024': 1000 })]);
    stored.delete('sync.pendingChangeSince');
    // One of two years: Dexie reports it as the path "yearEndValues.2024".
    await bridge.apply([update({ '2024': null })]);
    expect(sync.status().pendingChangeSince).toBeDefined();

    await bridge.apply([update({ '2023': null })]);
    stored.delete('sync.pendingChangeSince');
    await bridge.apply([update({ '2022': null })]);
    expect(sync.status().pendingChangeSince).toBeUndefined();
  });

  it('refuses the current year', async () => {
    const plan = await bridge.apply([update({ [thisYear]: 1000 })]);
    expect(plan.ok).toBe(false);
    expect((await db.assets.get(1))?.yearEndValues).toEqual({ '2023': 900 });
  });

  it('refuses something other than a map of years', async () => {
    const op: Operation = { op: 'update', kind: 'asset', id: 1, data: { yearEndValues: 5 } };
    expect((await bridge.apply([op])).ok).toBe(false);
  });

  it('lists the missing years per asset and across them', async () => {
    const [row] = (await bridge.list({ kind: 'asset' })).rows;
    const missing = [2022, ...Array.from({ length: thisYear - 2024 }, (_, i) => 2024 + i)];
    expect(row.missingYearEnds).toEqual(missing);
    expect((await bridge.overview()).yearEndGaps).toEqual([
      { assetId: 1, name: 'Fund', years: missing },
    ]);
  });
});

describe('insights', () => {
  const insight = (data: Record<string, unknown> = {}): Operation => ({
    op: 'create',
    kind: 'insight',
    data: {
      subject: 'asset',
      subjectId: 1,
      topic: 'review',
      tone: 'good',
      label: 'KEEP',
      summary: 'Nothing to do',
      ...data,
    },
  });

  beforeEach(async () => void (await db.assets.add({ ...asset, id: 1 })));

  it('a new one replaces the last on the same topic only, and the app stamps it', async () => {
    await bridge.apply([insight(), insight({ topic: 'costs' })]);
    const plan = await bridge.apply([insight({ label: 'MOVE', tone: 'act' })]);

    expect(plan.changes).toMatchObject([{ table: 'insights', type: 'updated' }]);
    const rows = await db.insights.toArray();
    expect(rows.map(row => [row.topic, row.label])).toEqual([
      ['review', 'MOVE'],
      ['costs', 'KEEP'],
    ]);
    expect(rows[0]).toMatchObject({ by: 'terminal', blocks: [], sources: [] });
    expect(rows[0].createdAt).toBeInstanceOf(Date);
  });

  it('takes one on the portfolio without an id', async () => {
    const plan = await bridge.apply([insight({ subject: 'portfolio', subjectId: undefined })]);
    expect(plan.issues[0]?.message).toContain('subjectId');
    const data = insight({ subject: 'portfolio' }).data!;
    delete data.subjectId;
    expect((await bridge.apply([{ op: 'create', kind: 'insight', data }])).ok).toBe(true);
    expect((await bridge.list({ kind: 'insight', parentId: 0 })).total).toBe(1);
  });

  it.each([
    ['an asset that does not exist', insight({ subjectId: 99 })],
    ['a goal that does not exist', insight({ subject: 'goal', subjectId: 99 })],
    ['a stamp of its own', insight({ createdAt: '2020-01-01' })],
    ['a script link', insight({ sources: [{ title: 'x', url: 'javascript:alert(1)' }] })],
  ])('refuses %s', async (_name, operation) => {
    expect((await bridge.apply([operation])).ok).toBe(false);
    expect(await db.insights.count()).toBe(0);
  });
});
