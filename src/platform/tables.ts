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
 * - `goals.createdAt`, `plans.createdAt` and `insights.createdAt` record when something happened
 *   rather than which day it is *for*.
 *
 * Both lists are rehydrated from JSON (backup, snapshot); only `days` are
 * truncated. Only top-level fields are walked, so a row must hold no nested Date:
 * one would arrive from a snapshot as a string and stay one.
 *
 * Index only what a repository queries (`where`/`orderBy`); every index costs each write.
 * Changing a `schema` string changes the store: bump `SCHEMA_VERSION` with it.
 */
export const SCHEMA_VERSION = 29;

interface TableSpec {
  schema: string;
  days: readonly string[];
  instants: readonly string[];
}

export const TABLES = {
  assets: {
    schema: '++id',
    days: ['maturityDate'],
    instants: ['manualValueUpdatedAt', 'scriptValueUpdatedAt'],
  },
  investments: {
    schema: '++id, assetId, sipId',
    days: ['date'],
    instants: [],
  },
  sips: {
    schema: '++id, assetId',
    days: ['startDate', 'endDate', 'lastGeneratedDate'],
    instants: [],
  },
  expenses: {
    schema: '++id',
    days: ['date'],
    instants: [],
  },
  loans: {
    schema: '++id',
    days: ['startDate', 'statementDate'],
    instants: [],
  },
  emis: {
    schema: '++id, loanId',
    days: ['startDate', 'endDate', 'lastGeneratedDate'],
    instants: [],
  },
  payments: {
    schema: '++id, loanId, emiId',
    days: ['date'],
    instants: [],
  },
  goals: {
    schema: '++id',
    days: ['maturityDate'],
    instants: ['createdAt'],
  },
  allocations: { schema: '++id, assetId, goalId', days: [], instants: [] },
  settings: { schema: 'id', days: [], instants: [] },
  currencyRates: {
    schema: '++id, &code',
    days: [],
    instants: ['manualUpdatedAt', 'scriptUpdatedAt'],
  },
  plans: { schema: '++id', days: [], instants: ['createdAt'] },
  insights: { schema: '++id, [subject+subjectId]', days: [], instants: ['createdAt'] },
} as const satisfies Record<string, TableSpec>;

export type TableName = keyof typeof TABLES;

export const TABLE_NAMES = Object.keys(TABLES) as TableName[];

/** Tables dropped from the store; `null` in the schema makes Dexie delete them. */
export const RETIRED_TABLES = ['memories', 'decisions'] as const;

function fieldsBy(pick: (spec: TableSpec) => readonly string[]): Record<string, readonly string[]> {
  return Object.fromEntries(
    TABLE_NAMES.map(name => [name, pick(TABLES[name])]).filter(([, fields]) => fields.length)
  );
}

/** The date-only columns: truncated to UTC midnight on every write. */
export const CALENDAR_DATE_FIELDS = fieldsBy(spec => spec.days);

/** Every Date column: turned back into a Date when rows arrive through JSON. */
export const DATE_FIELDS = fieldsBy(spec => [...spec.days, ...spec.instants]);
