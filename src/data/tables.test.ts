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
      version: 14,
      stores: {
        assets:
          '++id, name, description, category, currency, valueModel, interestRate, maturityDate, maturityAmount, manualValue, manualValueUpdatedAt, scriptValue, scriptValueUpdatedAt',
        investments: '++id, assetId, sipId, type, quantity, totalAmount, date',
        sips: '++id, assetId, quantity, price, startDate, endDate, frequency, lastGeneratedDate',
        expenses: '++id, amount, currency, date, category, isEssential, description',
        loans: '++id, name, principalAmount, currency, startDate, description',
        emis: '++id, loanId, name, amount, frequency, startDate, endDate, lastGeneratedDate',
        payments: '++id, loanId, emiId, date, amount, description',
        goals: '++id, name, targetAmount, maturityDate, inflationRate, currency, createdAt',
        allocations: '++id, assetId, goalId, allocationPercentage',
        settings: 'id',
        currencyRates: '++id, &code',
        decisions: '++id, createdAt, category, action, status',
      },
    });
  });
});
