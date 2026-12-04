/**
 * Every table, in dependency order. The one list a new table is added to: the
 * Dexie schema, `ALL_TABLES`, the calendar-date hooks, `rehydrateDates`, the
 * auto-sync listener, backup and the sync snapshot are all derived from it.
 *
 * `days` are calendar days, stored as UTC midnight (see `CalendarDateFields`).
 * `instants` are machine timestamps and keep their time:
 *
 * - `assets.manualValueUpdatedAt` / `scriptValueUpdatedAt` and
 *   `currencyRates.manualUpdatedAt` / `scriptUpdatedAt` drive "is this value
 *   stale?" checks against a one-day threshold (`Asset.isScriptValueStale`), so
 *   the time of day is the content.
 * - `goals.createdAt`, `decisions.createdAt` / `reviewedAt` record when
 *   something happened rather than which day it is *for*.
 *
 * Both lists are rehydrated from JSON (backup, snapshot); only `days` are
 * truncated. Only top-level fields are walked, so `decisions.evidence` must hold
 * no Date: a nested one would arrive from a snapshot as a string and stay one.
 *
 * Changing a `schema` string changes the store: bump `SCHEMA_VERSION` with it.
 */
export const SCHEMA_VERSION = 14;

interface TableSpec {
  schema: string;
  days: readonly string[];
  instants: readonly string[];
}

export const TABLES = {
  assets: {
    schema:
      '++id, name, description, category, currency, valueModel, interestRate, maturityDate, maturityAmount, manualValue, manualValueUpdatedAt, scriptValue, scriptValueUpdatedAt',
    days: ['maturityDate'],
    instants: ['manualValueUpdatedAt', 'scriptValueUpdatedAt'],
  },
  investments: {
    schema: '++id, assetId, sipId, type, quantity, totalAmount, date',
    days: ['date'],
    instants: [],
  },
  sips: {
    schema: '++id, assetId, quantity, price, startDate, endDate, frequency, lastGeneratedDate',
    days: ['startDate', 'endDate', 'lastGeneratedDate'],
    instants: [],
  },
  expenses: {
    schema: '++id, amount, currency, date, category, isEssential, description',
    days: ['date'],
    instants: [],
  },
  loans: {
    schema: '++id, name, principalAmount, currency, startDate, description',
    days: ['startDate'],
    instants: [],
  },
  emis: {
    schema: '++id, loanId, name, amount, frequency, startDate, endDate, lastGeneratedDate',
    days: ['startDate', 'endDate', 'lastGeneratedDate'],
    instants: [],
  },
  payments: {
    schema: '++id, loanId, emiId, date, amount, description',
    days: ['date'],
    instants: [],
  },
  goals: {
    schema: '++id, name, targetAmount, maturityDate, inflationRate, currency, createdAt',
    days: ['maturityDate'],
    instants: ['createdAt'],
  },
  allocations: { schema: '++id, assetId, goalId, allocationPercentage', days: [], instants: [] },
  settings: { schema: 'id', days: [], instants: [] },
  currencyRates: {
    schema: '++id, &code',
    days: [],
    instants: ['manualUpdatedAt', 'scriptUpdatedAt'],
  },
  decisions: {
    schema: '++id, createdAt, category, action, status',
    days: [],
    instants: ['createdAt', 'reviewedAt'],
  },
} as const satisfies Record<string, TableSpec>;

export type TableName = keyof typeof TABLES;

export const TABLE_NAMES = Object.keys(TABLES) as TableName[];

/** Tables dropped from the store; `null` in the schema makes Dexie delete them. */
export const RETIRED_TABLES = ['memories'] as const;

function fieldsBy(pick: (spec: TableSpec) => readonly string[]): Record<string, readonly string[]> {
  return Object.fromEntries(
    TABLE_NAMES.map(name => [name, pick(TABLES[name])]).filter(([, fields]) => fields.length)
  );
}

/** The date-only columns: truncated to UTC midnight on every write. */
export const CALENDAR_DATE_FIELDS = fieldsBy(spec => spec.days);

/** Every Date column: turned back into a Date when rows arrive through JSON. */
export const DATE_FIELDS = fieldsBy(spec => [...spec.days, ...spec.instants]);
