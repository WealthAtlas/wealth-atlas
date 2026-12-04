import { readAllTables, withTransaction } from '@/data/database';
import { emitDatabaseReplaced } from '@/data/databaseEvents';
import { AutoSyncService } from '@/data/sync/AutoSyncService';
import { ValueModel } from '../entities/assets/ValueModel';
import { isoDate, parseIsoDay } from '../utils/DateUtils';
import { Logger } from '../utils/Logger';
import {
  validateAsset,
  validateDecisionEntry,
  validateEMI,
  validateExpense,
  validateGoal,
  validateInvestment,
  validateLoan,
  validatePayment,
  validateSIP,
} from '../validation/EntityValidators';
import { summariseIssues, ValidationIssue } from '../validation/ValidationIssue';
import { AssetService } from './AssetService';
import { BackupService } from './BackupService';
import { CurrencyService } from './CurrencyService';
import { DashboardService } from './DashboardService';
import { DecisionJournalService } from './DecisionJournalService';
import { ExpenseService } from './ExpenseService';
import { computeGoalProgress, GoalService } from './GoalService';
import { LoanService } from './LoanService';

/**
 * What an outside Claude session may do with this database, over the bridge
 * (`mcp/`). It adds no rules of its own: reads and writes go through the same
 * services and validators the screens use.
 */

export type RecordKind =
  'asset' | 'transaction' | 'sip' | 'expense' | 'loan' | 'emi' | 'payment' | 'goal' | 'decision';

export interface Operation {
  op: 'create' | 'update' | 'delete';
  kind: RecordKind;
  id?: number;
  /** Names a record this batch creates, so a later operation can use `$name` as its id. */
  ref?: string;
  data?: Record<string, unknown>;
}

export interface Change {
  table: string;
  type: 'created' | 'updated' | 'deleted';
  id: number;
  before?: Row;
  after?: Row;
}

export interface Plan {
  ok: boolean;
  issues: { index: number; message: string }[];
  changes: Change[];
  duplicates: { index: number; existingId: number }[];
  /** Of the rows about to be overwritten or removed, as they stood. */
  fingerprint: string;
}

export interface ListQuery {
  kind: RecordKind;
  from?: string;
  to?: string;
  parentId?: number;
  limit?: number;
}

type Row = Record<string, unknown>;
type FieldType = 'string' | 'number' | 'boolean' | 'day';

interface KindSpec {
  table: string;
  dateField: string;
  /** The only fields a caller may set. Value scripts are code and are left out on purpose. */
  fields: Record<string, FieldType>;
  defaults?: Row;
  validate: (row: Row) => ValidationIssue[];
}

const validator = <T>(validate: (row: T) => ValidationIssue[]) =>
  validate as unknown as (row: Row) => ValidationIssue[];

const schedule = { startDate: 'day', endDate: 'day', frequency: 'string' } as const;

const KINDS: Record<RecordKind, KindSpec> = {
  asset: {
    table: 'assets',
    dateField: 'maturityDate',
    fields: {
      name: 'string',
      description: 'string',
      category: 'string',
      currency: 'string',
      valueModel: 'string',
      interestRate: 'number',
      maturityDate: 'day',
      maturityAmount: 'number',
      manualValue: 'number',
    },
    defaults: { description: '' },
    validate: validator(validateAsset),
  },
  transaction: {
    table: 'investments',
    dateField: 'date',
    fields: {
      assetId: 'number',
      type: 'string',
      quantity: 'number',
      totalAmount: 'number',
      date: 'day',
    },
    validate: validator(validateInvestment),
  },
  sip: {
    table: 'sips',
    dateField: 'startDate',
    fields: { assetId: 'number', quantity: 'number', price: 'number', ...schedule },
    validate: validator(validateSIP),
  },
  expense: {
    table: 'expenses',
    dateField: 'date',
    fields: {
      amount: 'number',
      currency: 'string',
      date: 'day',
      category: 'string',
      isEssential: 'boolean',
      description: 'string',
    },
    defaults: { description: '', isEssential: false },
    validate: validator(validateExpense),
  },
  loan: {
    table: 'loans',
    dateField: 'startDate',
    fields: {
      name: 'string',
      description: 'string',
      principalAmount: 'number',
      currency: 'string',
      startDate: 'day',
    },
    defaults: { description: '' },
    validate: validator(validateLoan),
  },
  emi: {
    table: 'emis',
    dateField: 'startDate',
    fields: { loanId: 'number', name: 'string', amount: 'number', ...schedule },
    validate: validator(validateEMI),
  },
  payment: {
    table: 'payments',
    dateField: 'date',
    fields: { loanId: 'number', description: 'string', date: 'day', amount: 'number' },
    defaults: { description: '' },
    validate: validator(validatePayment),
  },
  goal: {
    table: 'goals',
    dateField: 'maturityDate',
    fields: {
      name: 'string',
      targetAmount: 'number',
      maturityDate: 'day',
      inflationRate: 'number',
      currency: 'string',
    },
    validate: validator(validateGoal),
  },
  decision: {
    table: 'decisions',
    dateField: 'createdAt',
    fields: {
      category: 'string',
      action: 'string',
      status: 'string',
      amount: 'number',
      currency: 'string',
      rationale: 'string',
    },
    defaults: { evidence: {} },
    validate: validator(validateDecisionEntry),
  },
};

const PARENTS: [field: string, table: string][] = [
  ['assetId', 'assets'],
  ['loanId', 'loans'],
];

/** Rows that look like one already recorded are worth a second look before importing. */
const DUPLICATE_KEYS: Partial<Record<RecordKind, string[]>> = {
  expense: ['date', 'amount', 'currency'],
  transaction: ['assetId', 'date', 'totalAmount', 'type'],
  payment: ['loanId', 'date', 'amount'],
};

/** Script fields never leave the app; the embedded copies are legacy dead weight. */
const HIDDEN = ['script', 'scriptValue', 'scriptValueUpdatedAt', 'investments', 'sips'];

function toWire(row: Row): Row {
  return Object.fromEntries(
    Object.entries(row)
      .filter(([key, value]) => !HIDDEN.includes(key) && value !== undefined)
      .map(([key, value]) => {
        if (!(value instanceof Date)) return [key, value];
        // `createdAt` and the value stamps are instants; every other date is a calendar day.
        const isInstant = key.endsWith('UpdatedAt') || key.endsWith('At');
        return [key, isInstant ? value.toISOString() : isoDate(value)];
      })
  );
}

function hash(text: string): string {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  return (value >>> 0).toString(16);
}

async function readRows(): Promise<Record<string, Row[]>> {
  return (await readAllTables()) as Record<string, Row[]>;
}

function diff(before: Record<string, Row[]>, after: Record<string, Row[]>): Change[] {
  return Object.values(KINDS).flatMap(({ table }) => {
    const old = new Map(before[table].map(row => [row.id as number, row]));
    const changes: Change[] = [];
    for (const row of after[table]) {
      const id = row.id as number;
      const previous = old.get(id);
      old.delete(id);
      if (!previous) changes.push({ table, type: 'created', id, after: toWire(row) });
      else if (JSON.stringify(previous) !== JSON.stringify(row)) {
        changes.push({ table, type: 'updated', id, before: toWire(previous), after: toWire(row) });
      }
    }
    for (const [id, row] of old) changes.push({ table, type: 'deleted', id, before: toWire(row) });
    return changes;
  });
}

class Abort extends Error {}

export class BridgeService {
  private readonly assetService = new AssetService();
  private readonly loanService = new LoanService();
  private readonly goalService = new GoalService();
  private readonly expenseService = new ExpenseService();
  private readonly journalService = new DecisionJournalService();
  private readonly currencyService = new CurrencyService();
  private readonly dashboardService = new DashboardService();

  public async handle(method: string, params: unknown): Promise<unknown> {
    const input = (params ?? {}) as { operations: Operation[]; fingerprint?: string };
    switch (method) {
      case 'overview':
        return this.overview();
      case 'list':
        return this.list(params as ListQuery);
      case 'preview':
        return this.preview(input.operations);
      case 'apply':
        return this.apply(input.operations, input.fingerprint);
      case 'backup':
        return BackupService.exportData();
      default:
        throw new Error(`Unknown bridge method "${method}"`);
    }
  }

  public async overview(): Promise<Record<string, unknown>> {
    const { converter } = await this.currencyService.getCurrencyState();
    const { metrics, categories, upcoming, overdueLoans, drift, goals, spendingThisMonth } =
      await this.dashboardService.getDashboard(converter);
    return {
      baseCurrency: metrics.currency,
      metrics,
      categories,
      upcoming,
      overdueLoans,
      drift,
      goals,
      spendingThisMonth,
    };
  }

  public async list({ kind, from, to, parentId, limit = 500 }: ListQuery) {
    const spec = KINDS[kind];
    if (!spec) throw new Error(`Unknown record kind "${kind}"`);
    const computed = await this.computedFields(kind);
    const rows = (await readRows())[spec.table]
      .filter(row => parentId === undefined || (row.assetId ?? row.loanId) === parentId)
      .map((row): Row => ({ ...toWire(row), ...computed.get(row.id as number) }))
      .filter(row => {
        const day = String(row[spec.dateField] ?? '').slice(0, 10);
        return (!from || day >= from) && (!to || (day !== '' && day <= to));
      });
    return { total: rows.length, rows: rows.slice(0, limit) };
  }

  /** Runs the batch and rolls it back, reporting what it would have done. */
  public async preview(operations: Operation[]): Promise<Plan> {
    // Suppressed so a rolled-back write leaves no unpushed-change mark. The
    // wrapper spans one local transaction and never a network wait.
    return AutoSyncService.withoutScheduling(() => this.run(operations, { commit: false }));
  }

  public async apply(operations: Operation[], fingerprint?: string): Promise<Plan> {
    // Previewed first: an aborted real write would still mark the device as changed.
    const preview = await this.preview(operations);
    if (!preview.ok) return preview;
    if (fingerprint !== undefined && fingerprint !== preview.fingerprint) {
      const message = 'These records changed since the preview. Preview again.';
      return { ...preview, ok: false, issues: [{ index: 0, message }] };
    }

    const plan = await this.run(operations, { commit: true });
    if (plan.ok) await this.afterWrite();
    return plan;
  }

  private async afterWrite(): Promise<void> {
    try {
      // A new or edited schedule has no generated rows until it is converted,
      // which is automatic work, as at startup.
      await AutoSyncService.withoutScheduling(async () => {
        await this.assetService.createSIPInvestments();
        await this.loanService.createEMIPayments();
      });
    } catch (error) {
      Logger.warn('Could not convert schedules after a bridge write:', error);
    }
    emitDatabaseReplaced();
    void this.assetService
      .updateValues()
      .catch(error => Logger.warn('Could not refresh the value scripts:', error));
  }

  private async run(operations: Operation[], { commit }: { commit: boolean }): Promise<Plan> {
    const plan: Plan = { ok: true, issues: [], changes: [], duplicates: [], fingerprint: '' };
    try {
      await withTransaction(async () => {
        const before = await readRows();
        const refs = new Map<string, number>();
        for (const [index, operation] of operations.entries()) {
          try {
            const issues = await this.execute(operation, refs, index, before, plan);
            if (issues.length > 0) {
              plan.issues.push({ index, message: summariseIssues(issues) });
            }
          } catch (error) {
            // A failed write has already doomed the transaction, so stop here.
            const message = error instanceof Error ? error.message : String(error);
            plan.issues.push({ index, message });
            break;
          }
        }
        plan.changes = diff(before, await readRows());
        plan.fingerprint = hash(JSON.stringify(plan.changes.map(change => change.before ?? null)));
        plan.ok = plan.issues.length === 0;
        if (!commit || !plan.ok) throw new Abort();
      });
    } catch (error) {
      if (!(error instanceof Abort) && plan.issues.length === 0) throw error;
      plan.ok = plan.issues.length === 0;
    }
    return plan;
  }

  private async execute(
    { op, kind, id, ref, data = {} }: Operation,
    refs: Map<string, number>,
    index: number,
    before: Record<string, Row[]>,
    plan: Plan
  ): Promise<ValidationIssue[]> {
    const spec = KINDS[kind];
    if (!spec) return [{ field: 'kind', message: `Unknown record kind "${kind}"` }];
    if (!['create', 'update', 'delete'].includes(op)) {
      return [{ field: 'op', message: `Unknown operation "${op}"` }];
    }
    if (kind === 'decision' && op === 'update') {
      return [{ field: 'op', message: 'A decision can be recorded or deleted, not edited' }];
    }

    const current = (await readRows())[spec.table].find(row => row.id === id);
    if (op !== 'create' && !current) {
      return [{ field: 'id', message: `No ${kind} with id ${id}` }];
    }
    if (op === 'delete') {
      await this.remove(kind, id!);
      return [];
    }

    const issues: ValidationIssue[] = [];
    const values: Row = {};
    let allocations: { assetId: number; percentage: number }[] | undefined;
    const resolve = (value: unknown) =>
      typeof value === 'string' && value.startsWith('$') ? refs.get(value.slice(1)) : value;

    for (const [field, raw] of Object.entries(data)) {
      if (kind === 'goal' && field === 'allocations') {
        allocations = (raw as { assetId: unknown; percentage: number }[]).map(item => ({
          assetId: resolve(item.assetId) as number,
          percentage: item.percentage,
        }));
        continue;
      }
      const type = spec.fields[field];
      if (!type) {
        issues.push({ field, message: 'This field cannot be set' });
        continue;
      }
      const value = field.endsWith('Id') ? resolve(raw) : raw;
      if (value === null) {
        values[field] = undefined;
      } else if (type === 'day') {
        const day = typeof value === 'string' ? parseIsoDay(value) : undefined;
        if (!day) issues.push({ field, message: `"${String(value)}" is not a YYYY-MM-DD date` });
        values[field] = day;
      } else if (typeof value !== type) {
        issues.push({ field, message: `Expected a ${type}` });
      } else {
        values[field] = value;
      }
    }
    if (issues.length > 0) return issues;

    if (values.manualValue !== undefined) values.manualValueUpdatedAt = new Date();
    const row: Row =
      op === 'create'
        ? { ...spec.defaults, ...values, id: undefined, createdAt: new Date() }
        : { ...current, ...values };
    if (op === 'create' && kind !== 'goal' && kind !== 'decision') delete row.createdAt;
    // As the forms do: an edited schedule is regenerated from its start.
    if (op === 'update' && (kind === 'sip' || kind === 'emi')) row.lastGeneratedDate = undefined;

    issues.push(...spec.validate(row));
    if (kind === 'asset' && !Object.values(ValueModel).includes(row.valueModel as ValueModel)) {
      issues.push({ field: 'valueModel', message: 'Unknown valuation model' });
    }
    const tables = await readRows();
    for (const [field, table] of PARENTS) {
      if (field in spec.fields && !tables[table].some(parent => parent.id === row[field])) {
        issues.push({ field, message: `No record with id ${String(row[field])}` });
      }
    }
    if (issues.length > 0) return issues;

    if (op === 'create') {
      const keys = DUPLICATE_KEYS[kind];
      const twin =
        keys && before[spec.table].find(old => keys.every(key => sameValue(old[key], row[key])));
      if (twin) plan.duplicates.push({ index, existingId: twin.id as number });
      const createdId = await this.create(kind, row, allocations ?? []);
      if (ref) refs.set(ref, createdId);
    } else {
      await this.update(kind, row, allocations);
    }
    return [];
  }

  private async create(
    kind: RecordKind,
    row: Row,
    allocations: { assetId: number; percentage: number }[]
  ): Promise<number> {
    const value = row as never;
    // Without `id: undefined` in the stored row, or IndexedDB rejects the key.
    delete row.id;
    switch (kind) {
      case 'asset':
        return (await this.assetService.createAsset(value, { refreshValue: false })).id!;
      case 'transaction':
        return (await this.assetService.addInvestment(value)).id!;
      case 'sip':
        return (await this.assetService.addSIP(value)).id!;
      case 'expense':
        return (await this.expenseService.createExpense(value)).id!;
      case 'loan':
        return (await this.loanService.createLoan(value)).id!;
      case 'emi':
        return (await this.loanService.createEMI(value)).id!;
      case 'payment':
        return (await this.loanService.createPayment(value)).id!;
      case 'goal':
        return (await this.goalService.createGoal(value, allocations)).id!;
      case 'decision':
        return (await this.journalService.record(value)).id!;
    }
  }

  private async update(
    kind: RecordKind,
    row: Row,
    allocations: { assetId: number; percentage: number }[] | undefined
  ): Promise<void> {
    const value = row as never;
    switch (kind) {
      case 'asset':
        await this.assetService.updateAsset(value, { refreshValue: false });
        break;
      case 'transaction':
        await this.assetService.updateInvestment(value);
        break;
      case 'sip':
        await this.assetService.updateSIP(value);
        break;
      case 'expense':
        await this.expenseService.updateExpense(value);
        break;
      case 'loan':
        await this.loanService.updateLoan(value);
        break;
      case 'emi':
        await this.loanService.updateEMI(value);
        break;
      case 'payment':
        await this.loanService.updatePayment(value);
        break;
      case 'goal': {
        const kept = (await readRows()).allocations
          .filter(item => item.goalId === row.id)
          .map(item => ({
            assetId: item.assetId as number,
            percentage: item.allocationPercentage as number,
          }));
        await this.goalService.updateGoal(row.id as number, value, allocations ?? kept);
        break;
      }
      case 'decision':
        break;
    }
  }

  private async remove(kind: RecordKind, id: number): Promise<void> {
    const remove: Record<RecordKind, () => Promise<void>> = {
      asset: () => this.assetService.deleteAsset(id),
      transaction: () => this.assetService.deleteInvestment(id),
      sip: () => this.assetService.deleteSIP(id),
      expense: () => this.expenseService.deleteExpense(id),
      loan: () => this.loanService.deleteLoan(id),
      emi: () => this.loanService.deletePaymentSchedule(id),
      payment: () => this.loanService.deletePayment(id),
      goal: () => this.goalService.deleteGoal(id),
      decision: () => this.journalService.delete(id),
    };
    await remove[kind]();
  }

  private async computedFields(kind: RecordKind): Promise<Map<number, Row>> {
    if (kind === 'asset') {
      return new Map(
        (await this.assetService.getAssets()).map(asset => [
          asset.id!,
          {
            value: asset.getValue(),
            invested: asset.getTotalInvestedAmount(),
            profitLoss: asset.getProfitLoss(),
            irr: asset.getIRR(),
            holdings: asset.getCurrentHoldings(),
          },
        ])
      );
    }
    if (kind === 'loan') {
      return new Map(
        (await this.loanService.getLoans()).map(loan => [
          loan.id!,
          {
            outstandingPrincipal: loan.getOutstandingPrincipal(),
            remainingRepayments: loan.getOutstandingAmount(),
          },
        ])
      );
    }
    if (kind === 'goal') {
      const { converter } = await this.currencyService.getCurrencyState();
      return new Map(
        (await this.goalService.getAllGoals()).map(goal => [
          goal.id!,
          {
            progress: computeGoalProgress(goal, converter),
            allocations: goal.allocations.map(item => ({
              assetId: item.assetId,
              percentage: item.allocationPercentage,
            })),
          },
        ])
      );
    }
    return new Map();
  }
}

function sameValue(a: unknown, b: unknown): boolean {
  return a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b;
}
