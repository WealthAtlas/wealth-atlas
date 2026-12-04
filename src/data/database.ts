import Dexie, { Table } from 'dexie';
import { IAsset } from '../domain/entities/assets/Asset';
import { IInvestment } from '../domain/entities/assets/Investment';
import { ISIP } from '../domain/entities/assets/SIP';
import { IExpense } from '../domain/entities/expenses/Expense';
import { IDecisionEntry } from '../domain/entities/journal/DecisionEntry';
import { IAllocation } from '../domain/entities/goals/Allocation';
import { IGoal } from '../domain/entities/goals/Goal';
import { IEMI } from '../domain/entities/loans/EMI';
import { ILoan } from '../domain/entities/loans/Loan';
import { IPayment } from '../domain/entities/loans/Payment';
import { ICurrencyRate } from '../domain/entities/shared/CurrencyRate';
import { ISettings } from '../domain/entities/shared/Settings';
import { calendarDateModifications, normaliseCalendarDates } from './CalendarDateFields';
import { AutoSyncService } from './sync/AutoSyncService';

export class WealthAtlasDB extends Dexie {
  assets!: Table<IAsset>;
  investments!: Table<IInvestment>;
  sips!: Table<ISIP>;
  expenses!: Table<IExpense>;
  loans!: Table<ILoan>;
  emis!: Table<IEMI>;
  payments!: Table<IPayment>;
  goals!: Table<IGoal>;
  allocations!: Table<IAllocation>;
  settings!: Table<ISettings>;
  currencyRates!: Table<ICurrencyRate>;
  decisions!: Table<IDecisionEntry>;

  constructor() {
    super('WealthAtlasDB');
    this.setupSchema();
    this.setupCalendarDates();
    this.setupAutoSync();
  }

  /**
   * One version, declared whole.
   *
   * Dexie diffs this against whatever the device actually holds, so a store left
   * at an older version picks up the index changes on open and nothing else.
   * There are no upgrade handlers on purpose: every transform the earlier
   * versions ran has long since run on every device that was there for it, and a
   * handler kept only for a device nobody has is a handler nothing tests.
   *
   * `memories: null` drops the table of the removed assistant.
   */
  private setupSchema(): void {
    this.version(14).stores({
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
      memories: null,
    });
  }

  /**
   * Truncates every calendar-day column on the way in, in one place.
   *
   * A repository cannot forget it here, and a new one cannot be written without
   * it. See `CalendarDateFields` for which columns are days and which are
   * instants, and why the distinction is load-bearing.
   */
  private setupCalendarDates(): void {
    const tables: Table<Record<string, unknown>>[] = [
      this.assets,
      this.investments,
      this.sips,
      this.expenses,
      this.loans,
      this.emis,
      this.payments,
      this.goals,
      this.allocations,
      this.settings,
      this.currencyRates,
      this.decisions,
    ] as unknown as Table<Record<string, unknown>>[];

    for (const table of tables) {
      table.hook('creating', (_primKey, obj) => {
        normaliseCalendarDates(table.name, obj as unknown as Record<string, unknown>);
      });
      table.hook('updating', modifications => {
        const mods = modifications as Record<string, unknown>;
        const days = calendarDateModifications(table.name, mods);
        // Folded into `mods` as well as returned, so that `AutoSyncService`'s own
        // `updating` hook judges the values that will actually be stored: a
        // re-save of an already-clean row stays a no-op and arms no push, while
        // one that genuinely normalises a legacy value counts as the change it is.
        Object.assign(mods, days);
        return days;
      });
    }
  }

  private setupAutoSync(): void {
    // Initialize auto-sync service when database is ready
    this.on('ready', () => {
      AutoSyncService.startListening();
    });
  }
}

export const db = new WealthAtlasDB();

/** Every table, in dependency order. Used for whole-database transactions. */
export const ALL_TABLES = [
  db.assets,
  db.investments,
  db.sips,
  db.expenses,
  db.loans,
  db.emis,
  db.payments,
  db.goals,
  db.allocations,
  db.settings,
  db.currencyRates,
  db.decisions,
];

/**
 * Every table's rows keyed by its name — the shape a sync snapshot and a backup
 * file both carry. Driven by `ALL_TABLES`, so a new table travels in both once
 * it is listed there.
 */
export async function readAllTables(): Promise<Record<string, unknown[]>> {
  const rows = await Promise.all(ALL_TABLES.map(table => table.toArray()));
  const data = Object.fromEntries(
    ALL_TABLES.map((table, index) => [table.name, rows[index] as unknown[]])
  );
  return { ...data, settings: data.settings.map(withoutRetiredSettings) };
}

/**
 * Settings fields of the removed in-app AI. Rows written before still hold them,
 * API keys included, and neither a backup file nor the cloud should carry them on.
 */
function withoutRetiredSettings(row: unknown): unknown {
  const kept = { ...(row as Record<string, unknown>) };
  delete kept.ai;
  delete kept.news;
  delete kept.memory;
  return kept;
}

/**
 * Empties every table and writes `data` in; a table missing from `data` stays
 * empty. Call it inside one transaction and `AutoSyncService.withoutScheduling`,
 * or a failure leaves a wiped store and every row arms a push. `add` refuses a
 * duplicate id (a restore file should never hold one); `put` lets the last win.
 */
export async function replaceAllTables(
  data: Record<string, unknown[] | undefined>,
  write: 'add' | 'put'
): Promise<void> {
  await Promise.all(ALL_TABLES.map(table => table.clear()));
  // Rows arrive untyped from JSON; each table's own type is not checkable here.
  for (const table of ALL_TABLES as Table<unknown>[]) {
    const rows = data[table.name] ?? [];
    await (write === 'add' ? table.bulkAdd(rows) : table.bulkPut(rows));
  }
}

/**
 * Why the store would not open.
 *
 * `stale-build` is the one that matters, and it is not a corruption: IndexedDB
 * refuses to open a database at a version higher than the code asks for, so it
 * means *this bundle is older than the data on this device*. A PWA makes that
 * ordinary rather than exotic — a service worker can serve a precached build for
 * as long as it likes, and one device updating before another is the whole
 * premise of syncing.
 */
export type DatabaseOpenFailure = 'stale-build' | 'unavailable';

/**
 * Opens the store, reporting why rather than throwing.
 *
 * Nothing used to ask. Dexie opens lazily on the first query, so a store that
 * cannot open surfaced as every screen failing at once with no explanation —
 * and the only remedy a user can find on their own is to clear the site's
 * storage, which is where all their records are. That is how a failure to
 * *read* became a permanent loss.
 */
export async function openDatabase(): Promise<DatabaseOpenFailure | undefined> {
  try {
    await db.open();
    return undefined;
  } catch (error) {
    // Dexie re-throws IndexedDB's own error, so the name is the browser's.
    const name = error instanceof Error ? error.name : '';
    if (name === 'VersionError') return 'stale-build';
    return 'unavailable';
  }
}

/** One row by id, or undefined for an id that cannot be a key. */
export async function readRow(table: string, id: unknown): Promise<unknown> {
  return typeof id === 'number' ? db.table(table).get(id) : undefined;
}

/**
 * Runs `fn` inside a single read-write transaction spanning every table, so a
 * multi-entity write (such as applying an import plan) is all-or-nothing.
 */
export function withTransaction<T>(fn: () => Promise<T>): Promise<T> {
  return db.transaction('rw', ALL_TABLES, fn);
}
