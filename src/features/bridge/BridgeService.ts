import { readAllTables, readRow, withTransaction } from '@/platform/database';
import { emitDatabaseReplaced } from '@/platform/databaseEvents';
import { AutoSyncService } from '@/platform/sync/AutoSyncService';
import { isoDate, parseIsoDay } from '@/shared/DateUtils';
import { Logger } from '@/shared/Logger';
import { assetClassesOf, IAssetClass, ISettings, SETTINGS_ID } from '@/shared/Settings';
import {
  validateAsset,
  validateGoal,
  validateInvestment,
  validateScript,
  validateSIP,
  validateAssetClasses,
  AllocationPolicyService,
  AssetService,
  computeGoalProgress,
  GoalService,
} from '@/features/wealth';
import { summariseIssues, ValidationIssue } from '@/shared/ValidationIssue';
import { validateInsight } from '@/shared/Insight';
import { parseYearlyRates } from '@/shared/CurrencyConfig';
import { BackupService } from '@/platform/BackupService';
import { CurrencyService } from '@/platform/CurrencyService';
import { InsightService } from '@/platform/InsightService';
import { SecretService } from '@/platform/SecretService';
import { SettingsRepository } from '@/platform/SettingsRepository';
import { DashboardService } from '@/features/dashboard';
import { PlanService, validatePlanVersion } from '@/features/plan';
import { ExpenseService, validateExpense } from '@/features/expense';
import { LoanService, validateEMI, validateLoan, validatePayment } from '@/features/loan';

/**
 * What an outside Claude session may do with this database, over the bridge
 * (`mcp/`). It adds no rules of its own: reads and writes go through the same
 * services and validators the screens use.
 */

export type RecordKind =
  | 'asset'
  | 'transaction'
  | 'sip'
  | 'expense'
  | 'loan'
  | 'emi'
  | 'payment'
  | 'goal'
  | 'plan'
  | 'insight'
  | 'targetAllocation'
  | 'currencyRates';

/** Kinds written field by field; the other two are written whole by their own methods. */
type RowKind = Exclude<RecordKind, 'targetAllocation' | 'currencyRates'>;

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
  /** Like a stored record, or like an earlier operation in this batch. */
  duplicates: { index: number; existingId?: number; sameAs?: number }[];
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
/**
 * `yearMap`: years to numbers, merged into the stored map; a year set to null is removed.
 * `list`: written whole; its items are the validator's to check.
 */
type FieldType = 'string' | 'number' | 'boolean' | 'day' | 'yearMap' | 'list';

interface KindSpec {
  table: string;
  dateField: string;
  /** The only fields a caller may set. An asset's `script` also needs the user's switch. */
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
      assetClass: 'string',
      excludeFromAllocation: 'boolean',
      account: 'string',
      currency: 'string',
      isin: 'string',
      valueModel: 'string',
      interestRate: 'number',
      maturityDate: 'day',
      maturityAmount: 'number',
      manualValue: 'number',
      yearEndValues: 'yearMap',
      script: 'string',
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
      statementDate: 'day',
      statementBalance: 'number',
      statementRate: 'number',
    },
    defaults: { description: '' },
    validate: validator(validateLoan),
  },
  emi: {
    table: 'emis',
    dateField: 'startDate',
    fields: { loanId: 'number', amount: 'number', ...schedule },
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
  plan: {
    table: 'plans',
    dateField: 'createdAt',
    fields: { text: 'string', note: 'string' },
    validate: validator(validatePlanVersion),
  },
  insight: {
    table: 'insights',
    dateField: 'createdAt',
    fields: {
      subject: 'string',
      subjectId: 'number',
      topic: 'string',
      tone: 'string',
      label: 'string',
      summary: 'string',
      blocks: 'list',
      sources: 'list',
    },
    defaults: { subjectId: 0, blocks: [], sources: [], by: 'terminal' },
    validate: validator(validateInsight),
  },
  // Written by `setTargetAllocation`, not field by field.
  targetAllocation: { table: 'settings', dateField: '', fields: {}, validate: () => [] },
  // Written by `setYearlyRates`; only the closed years' averages, never a live rate or script.
  currencyRates: { table: 'currencyRates', dateField: '', fields: {}, validate: () => [] },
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

/**
 * Never sent as stored; `list` adds an asset's script back with secrets masked. The embedded copies
 * are legacy dead weight.
 */
const HIDDEN = ['script', 'scriptValue', 'scriptValueUpdatedAt', 'investments', 'sips'];

/** Catches a key still typed into a script; longest first, so no value is half replaced. */
function maskSecrets(script: unknown, secrets: Record<string, string>): string | undefined {
  if (typeof script !== 'string' || script.trim() === '') return undefined;
  return Object.entries(secrets)
    .sort(([, a], [, b]) => b.length - a.length)
    .reduce((text, [name, value]) => text.split(value).join(`[${name}]`), script);
}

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

/** Every table. Of the settings, only the target allocation ever leaves the app. */
async function readRows(): Promise<Record<string, Row[]>> {
  const rows = (await readAllTables()) as Record<string, Row[]>;
  const settings = rows.settings[0] as unknown as ISettings | undefined;
  const targets = assetClassesOf(settings ?? { targetAllocation: [] });
  return { ...rows, settings: [{ id: SETTINGS_ID, targets }] };
}

/**
 * Every table, with each goal carrying its allocations: they are replaced
 * wholesale on every goal save, so compared as rows of their own they would
 * show churn where nothing changed.
 */
async function snapshot(): Promise<Record<string, Row[]>> {
  const rows = await readRows();
  const goals = rows.goals.map(goal => ({
    ...goal,
    allocations: rows.allocations
      .filter(item => item.goalId === goal.id)
      .map(item => ({ assetId: item.assetId, percentage: item.allocationPercentage }))
      .sort((a, b) => Number(a.assetId) - Number(b.assetId)),
  }));
  return { ...rows, goals };
}

function diff(
  before: Record<string, Row[]>,
  after: Record<string, Row[]>,
  secrets: Record<string, string>
): Change[] {
  return Object.values(KINDS).flatMap(({ table }) => {
    // A script is shown only where it changes, so the preview says what will run.
    const wire = (row: Row, other?: Row): Row => {
      const script = row.script === other?.script ? undefined : maskSecrets(row.script, secrets);
      return { ...toWire(row), ...(script && { script }) };
    };
    const old = new Map(before[table].map(row => [row.id as number, row]));
    const changes: Change[] = [];
    for (const row of after[table]) {
      const id = row.id as number;
      const previous = old.get(id);
      old.delete(id);
      if (!previous) changes.push({ table, type: 'created', id, after: wire(row) });
      else if (JSON.stringify(previous) !== JSON.stringify(row)) {
        const sides = { before: wire(previous, row), after: wire(row, previous) };
        changes.push({ table, type: 'updated', id, ...sides });
      }
    }
    for (const [id, row] of old) changes.push({ table, type: 'deleted', id, before: wire(row) });
    return changes;
  });
}

type Twin = { existingId: number } | { sameAs: number };

function duplicateKey(kind: RecordKind, row: Row): string | undefined {
  const keys = DUPLICATE_KEYS[kind];
  if (!keys) return undefined;
  const values = keys.map(key => (row[key] instanceof Date ? isoDate(row[key]) : row[key]));
  return JSON.stringify([kind, ...values]);
}

/** The records already stored that a new one could repeat. */
function recorded(rows: Record<string, Row[]>): Map<string, Twin> {
  const seen = new Map<string, Twin>();
  for (const kind of Object.keys(DUPLICATE_KEYS) as RecordKind[]) {
    for (const row of rows[KINDS[kind].table]) {
      seen.set(duplicateKey(kind, row)!, { existingId: row.id as number });
    }
  }
  return seen;
}

class Abort extends Error {}

export class BridgeService {
  private readonly assetService = new AssetService();
  private readonly loanService = new LoanService();
  private readonly goalService = new GoalService();
  private readonly expenseService = new ExpenseService();
  private readonly planService = new PlanService();
  private readonly insightService = new InsightService();
  private readonly allocationService = new AllocationPolicyService();
  private readonly currencyService = new CurrencyService();
  private readonly dashboardService = new DashboardService();
  private readonly secretService = new SecretService();
  private readonly settingsRepository = new SettingsRepository();

  /** Read on every write, so switching it off stops the next one. */
  constructor(private readonly scriptsAllowed: () => boolean = () => false) {}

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
        // The relay writes it to disk, where a Claude Code session can read it.
        return BackupService.exportData({ withoutSecrets: true });
      default:
        throw new Error(`Unknown bridge method "${method}"`);
    }
  }

  public async overview(): Promise<Record<string, unknown>> {
    const { converter } = await this.currencyService.getCurrencyState();
    const missingRateYears = await this.currencyService.getMissingRateYears(
      await this.dashboardService.getFirstUseYears()
    );
    const {
      metrics,
      categories,
      upcoming,
      overdueLoans,
      drift,
      goals,
      spendingThisMonth,
      rateGaps,
    } = await this.dashboardService.getDashboard(converter);
    const plan = await this.planService.current();
    const today = new Date();
    const yearEndGaps = (await this.assetService.getAssets())
      .filter(asset => asset.getStatus(today) === 'active')
      .map(asset => ({
        assetId: asset.id,
        name: asset.name,
        years: asset.getMissingYearEnds(today),
      }))
      .filter(gap => gap.years.length > 0);
    return {
      plan: plan && { text: plan.text, savedAt: plan.createdAt, note: plan.note },
      baseCurrency: metrics.currency,
      // Every stored rate, today's or a year's, is units of this per one unit of its currency.
      rateCurrency: converter.getRateCurrency(),
      missingRateYears,
      rateGaps,
      yearEndGaps,
      secretNames: await this.secretService.names(),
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
    const secrets = (await this.settingsRepository.get()).secrets ?? {};
    const rows = (await readRows())[spec.table]
      .filter(
        row => parentId === undefined || (row.assetId ?? row.loanId ?? row.subjectId) === parentId
      )
      .map((row): Row => {
        const script = kind === 'asset' ? maskSecrets(row.script, secrets) : undefined;
        return { ...toWire(row), ...computed.get(row.id as number), ...(script && { script }) };
      })
      .filter(row => {
        const day = String(row[spec.dateField] ?? '').slice(0, 10);
        return (!from || day >= from) && (!to || (day !== '' && day <= to));
      });
    return { total: rows.length, rows: rows.slice(0, limit) };
  }

  /** Runs the batch and rolls it back, reporting what it would have done. */
  public async preview(operations: Operation[]): Promise<Plan> {
    return this.run(operations, { commit: false });
  }

  public async apply(operations: Operation[], fingerprint?: string): Promise<Plan> {
    // Previewed first: an aborted real write would still mark the device as changed.
    const preview = await this.preview(operations);
    if (!preview.ok) return preview;

    const expected = fingerprint ?? preview.fingerprint;
    const plan = await this.run(operations, { commit: true, expected });
    if (plan.ok) await this.afterWrite();
    return plan;
  }

  private async afterWrite(): Promise<void> {
    try {
      // A new or edited schedule may have instalments due that are not generated yet,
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

  private async run(
    operations: Operation[],
    { commit, expected }: { commit: boolean; expected?: string }
  ): Promise<Plan> {
    const plan: Plan = { ok: true, issues: [], changes: [], duplicates: [], fingerprint: '' };
    try {
      await withTransaction(async () => {
        if (!commit) AutoSyncService.discardCurrentTransaction();
        const before = await snapshot();
        const batch = { refs: new Map<string, number>(), seen: recorded(before), plan };
        for (const [index, operation] of operations.entries()) {
          try {
            const issues = await this.execute(operation, index, batch);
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
        const secrets = (await this.settingsRepository.get()).secrets ?? {};
        plan.changes = diff(before, await snapshot(), secrets);
        plan.fingerprint = hash(JSON.stringify(plan.changes.map(change => change.before ?? null)));
        // Checked inside the writing transaction, so nothing can slip in after it.
        if (expected !== undefined && expected !== plan.fingerprint) {
          const message = 'These records changed since the preview. Preview again.';
          plan.issues.push({ index: 0, message });
        }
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
    index: number,
    { refs, seen, plan }: { refs: Map<string, number>; seen: Map<string, Twin>; plan: Plan }
  ): Promise<ValidationIssue[]> {
    const spec = KINDS[kind];
    if (!spec) return [{ field: 'kind', message: `Unknown record kind "${kind}"` }];
    if (!['create', 'update', 'delete'].includes(op)) {
      return [{ field: 'op', message: `Unknown operation "${op}"` }];
    }
    if (kind === 'plan' && op !== 'create') {
      return [{ field: 'op', message: 'A plan is changed by creating a new version' }];
    }

    if (kind === 'insight' && op === 'update') {
      return [{ field: 'op', message: 'Create it again: it replaces the last one on that topic' }];
    }

    if (kind === 'targetAllocation') return this.setTargetAllocation(op, data);
    if (kind === 'currencyRates') return this.setYearlyRates(op, data);

    // Single rows from here on: a batch of hundreds must not read every table each time.
    const current = (await readRow(spec.table, id)) as Row | undefined;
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
      const problem = field === 'script' ? await this.scriptProblem(raw) : undefined;
      if (problem) {
        issues.push({ field, message: problem });
        continue;
      }
      const value = field.endsWith('Id') ? resolve(raw) : raw;
      if (value === null) {
        values[field] = spec.defaults?.[field];
      } else if (type === 'yearMap') {
        if (typeof value !== 'object' || Array.isArray(value)) {
          issues.push({ field, message: 'Expected years to values, such as {"2024": 590000}' });
          continue;
        }
        const merged = { ...(current?.[field] as Record<string, unknown> | undefined) };
        for (const [year, amount] of Object.entries(value)) {
          if (amount === null) delete merged[year];
          else merged[year] = amount;
        }
        // Empty is stored as absent, as the app's own save does: no change to push.
        values[field] = Object.keys(merged).length > 0 ? merged : undefined;
      } else if (type === 'day') {
        const day = typeof value === 'string' ? parseIsoDay(value) : undefined;
        if (!day) issues.push({ field, message: `"${String(value)}" is not a YYYY-MM-DD date` });
        values[field] = day;
      } else if (type === 'list') {
        if (!Array.isArray(value)) issues.push({ field, message: 'Expected a list' });
        values[field] = value;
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
    if (op === 'create' && !['goal', 'plan', 'insight'].includes(kind)) delete row.createdAt;

    issues.push(...spec.validate(row));
    for (const [field, table] of PARENTS) {
      if (field in spec.fields && !(await readRow(table, row[field]))) {
        issues.push({ field, message: `No record with id ${String(row[field])}` });
      }
    }
    const subjects = { asset: 'assets', goal: 'goals', loan: 'loans' } as const;
    const table = Object.entries(subjects).find(([subject]) => subject === row.subject)?.[1];
    if (table && !(await readRow(table, row.subjectId))) {
      issues.push({
        field: 'subjectId',
        message: `No ${String(row.subject)} with id ${String(row.subjectId)}`,
      });
    }
    if (kind === 'asset' && 'assetClass' in values) {
      const classes = (await this.allocationService.getAssetClasses()).map(c => c.category);
      if (!classes.includes(row.assetClass as string)) {
        const message = `Not one of the asset classes: ${classes.join(', ')}`;
        issues.push({ field: 'assetClass', message });
      }
    }
    if (issues.length > 0) return issues;

    if (op === 'create') {
      const key = duplicateKey(kind, row);
      const twin = key && seen.get(key);
      if (twin) plan.duplicates.push({ index, ...twin });
      else if (key) seen.set(key, { sameAs: index });
      const createdId = await this.create(kind, row, allocations ?? []);
      if (ref) refs.set(ref, createdId);
    } else {
      await this.update(kind, row, allocations);
    }
    return [];
  }

  /** Why this script may not be written; `null` (clear it) passes while the switch is on. */
  private async scriptProblem(script: unknown): Promise<string | undefined> {
    if (!this.scriptsAllowed()) {
      return 'Turn on "Let Claude change value scripts" in Settings → Claude first';
    }
    if (typeof script !== 'string') return undefined;
    const masked = (await this.secretService.names()).find(name => script.includes(`[${name}]`));
    if (masked) return `[${masked}] is a masked key; write secrets.${masked} instead`;
    return validateScript(script) ?? undefined;
  }

  /** The whole set at once: one share means nothing without the others. */
  private async setTargetAllocation(op: Operation['op'], data: Row): Promise<ValidationIssue[]> {
    const { targets, ...others } = data;
    if (op !== 'update' || !Array.isArray(targets) || Object.keys(others).length > 0) {
      const message = 'Only update with data.targets, the whole list';
      return [{ field: 'targets', message }];
    }
    const classes = targets as IAssetClass[];
    const issues = validateAssetClasses(classes, await this.allocationService.getClassesInUse());
    if (issues.length === 0) await this.allocationService.saveAssetClasses(classes);
    return issues;
  }

  /** Closed years' averages for one currency, merged over the stored ones. */
  private async setYearlyRates(op: Operation['op'], data: Row): Promise<ValidationIssue[]> {
    const { code, byYear, ...others } = data;
    if (op !== 'update' || typeof code !== 'string' || Object.keys(others).length > 0) {
      const message = 'Only update with data.code and data.byYear, such as {"2023": 102.68}';
      return [{ field: 'byYear', message }];
    }
    const { converter, currencies } = await this.currencyService.getCurrencyState();
    const currency = code.toUpperCase();
    if (currency === converter.getRateCurrency() || !currencies.includes(currency)) {
      const message = `${currency} is not a configured currency other than the rate currency`;
      return [{ field: 'code', message }];
    }
    const issues: string[] = [];
    const years = parseYearlyRates(currency, byYear, new Date().getUTCFullYear(), issues);
    if (!years) {
      if (issues.length === 0) issues.push('Give at least one year');
      return issues.map(message => ({ field: 'byYear', message }));
    }
    await this.currencyService.setYearlyRates(currency, years);
    return [];
  }

  private async create(
    kind: RowKind,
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
      case 'plan':
        return (await this.planService.save(value)).id!;
      case 'insight':
        return (await this.insightService.save(value)).id!;
    }
  }

  private async update(
    kind: RowKind,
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
        const stored = await this.goalService.getAllocations(row.id as number);
        const kept = [];
        for (const item of stored) {
          // Older data can hold allocations of deleted assets; a save drops them.
          if (!(await readRow('assets', item.assetId))) continue;
          kept.push({ assetId: item.assetId, percentage: item.allocationPercentage });
        }
        await this.goalService.updateGoal(row.id as number, value, allocations ?? kept);
        break;
      }
      case 'plan':
      case 'insight':
        break;
    }
  }

  private async remove(kind: RowKind, id: number): Promise<void> {
    const remove: Record<RowKind, () => Promise<void>> = {
      asset: () => this.assetService.deleteAsset(id),
      transaction: () => this.assetService.deleteInvestment(id),
      sip: () => this.assetService.deleteSIP(id),
      expense: () => this.expenseService.deleteExpense(id),
      loan: () => this.loanService.deleteLoan(id),
      emi: () => this.loanService.deletePaymentSchedule(id),
      payment: () => this.loanService.deletePayment(id),
      goal: () => this.goalService.deleteGoal(id),
      plan: async () => {},
      insight: () => this.insightService.delete(id),
    };
    await remove[kind]();
  }

  private async computedFields(kind: RecordKind): Promise<Map<number, Row>> {
    if (kind === 'asset') {
      const { converter } = await this.currencyService.getCurrencyState();
      return new Map(
        (await this.assetService.getAssets()).map(asset => {
          const primary = asset.getPrimaryFigures(converter);
          return [
            asset.id!,
            {
              // In the asset's own currency: how the holding did in its market.
              value: asset.getValue(),
              invested: asset.getTotalInvestedAmount(),
              received: asset.getTotalReceivedAmount(),
              dividends: asset.getDividends(),
              profitLoss: asset.getProfitLoss(),
              irr: asset.getIRR(),
              // In the primary currency, cost at each payment's year rate: currency movement included.
              primary: primary && { currency: converter.getBaseCurrency(), ...primary },
              holdings: asset.getCurrentHoldings(),
              // Closed years with no stored year-end value, for Claude to offer to fill.
              missingYearEnds: asset.getMissingYearEnds(new Date()),
              // Read as computed: a row saved before classes holds none.
              assetClass: asset.assetClass,
            },
          ];
        })
      );
    }
    if (kind === 'loan') {
      return new Map(
        (await this.loanService.getLoans()).map(loan => [
          loan.id!,
          {
            outstandingPrincipal: loan.getOutstandingPrincipal(),
            remainingRepayments: loan.getOutstandingAmount(),
            // For Claude to ask the user for one: until then the figures above are a guess.
            needsStatement: loan.needsStatement(),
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
