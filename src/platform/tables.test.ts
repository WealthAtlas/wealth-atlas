import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION, TABLES, TABLE_NAMES } from './tables';

/**
 * The store's schema, pinned. A changed index string with no version bump makes
 * Dexie refuse the store on every device that already opened the old one, so a
 * failure here means: bump `SCHEMA_VERSION`, then update both lines together.
 */
describe('TABLES', () => {
  it('declares the schema the devices already hold', () => {
    const stores = Object.fromEntries(TABLE_NAMES.map(name => [name, TABLES[name].schema]));
    expect({ version: SCHEMA_VERSION, stores }).toEqual({
      version: 28,
      stores: {
        assets: '++id',
        investments: '++id, assetId, sipId',
        sips: '++id, assetId',
        expenses: '++id',
        loans: '++id',
        emis: '++id, loanId',
        payments: '++id, loanId, emiId',
        goals: '++id',
        allocations: '++id, assetId, goalId',
        settings: 'id',
        currencyRates: '++id, &code',
        plans: '++id',
        insights: '++id, [subject+subjectId]',
      },
    });
  });
});
