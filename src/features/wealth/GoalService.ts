import { InsightRepository } from '@/platform/InsightRepository';
import { Asset } from './Asset';
import { withTransaction } from '@/platform/database';
import { AllocationRepository } from './AllocationRepository';
import { GoalRepository } from './GoalRepository';
import { Currency } from '@/shared/Currency';
import { CurrencyConverter, CurrencyDrift } from '@/shared/CurrencyConverter';
import { Allocation } from './Allocation';
import { Goal, IGoal } from './Goal';
import { AssetService } from './AssetService';
import { validateGoalAllocations } from './EntityValidators';
import { formatShare } from '@/shared/NumberFormat';

/**
 * Progress for one goal, every figure in the goal's own currency.
 *
 * The assets funding it each carry theirs: today's value converts at today's
 * rate, the projection at today's rate moved on by each currency's drift
 * (`CurrencyConverter.drift`), which is listed so the assumption is never hidden.
 *
 * `projectedValue` and `currentValue` answer different questions and are both
 * in use: the goal card measures the value the allocations are expected to
 * reach *by the maturity date* against an inflation-adjusted target — comparing
 * both sides at the same point in time — while the goals summary totals what
 * the allocations are worth *today*.
 */
export interface GoalProgress {
  /** Allocated asset value on the maturity date. */
  projectedValue: number;
  /** Allocated asset value as of now. */
  currentValue: number;
  targetAmount: number;
  inflationAdjustedTarget: number;
  /** `projectedValue` as a percentage of `inflationAdjustedTarget`. */
  progressPercentage: number;
  shortfall: number;
  yearsToMaturity: number;
  /**
   * Percent a year the shortfall is assumed to grow at: the allocated assets'
   * own IRR compounded with their currency's drift into the goal's, weighted by
   * what each contributes today, floored at 0. Their own
   * record rather than a house figure, and shown beside `monthlyNeeded` so the
   * assumption is never hidden. A market-priced asset younger than a year counts
   * at 0: one hot first year is not a record.
   */
  assumedReturn: number;
  /** Monthly saving that closes `shortfall` by the maturity date at `assumedReturn`. */
  monthlyNeeded: number;
  status: GoalStatus;
  /** The goal's currency: every amount above is in it. */
  currency: Currency;
  /** How each funding currency has moved against the goal's; the projection assumes it goes on. */
  drifts: CurrencyDrift[];
  /** Currencies with no rate, whose holdings contributed 0 to the figures above. */
  unratedCurrencies: Currency[];
}

/**
 * - `achieved`: what is allocated is already worth the inflation-adjusted target.
 * - `on-track`: it is projected to be worth it by the maturity date.
 * - `short`: it is not, and there is time left to save the difference.
 * - `past-due`: the date has passed without reaching it.
 */
export type GoalStatus = 'achieved' | 'on-track' | 'short' | 'past-due';

export function goalStatus(
  progress: Pick<
    GoalProgress,
    'currentValue' | 'projectedValue' | 'inflationAdjustedTarget' | 'yearsToMaturity'
  >
): GoalStatus {
  if (progress.currentValue >= progress.inflationAdjustedTarget) return 'achieved';
  if (progress.yearsToMaturity <= 0) return 'past-due';
  return progress.projectedValue >= progress.inflationAdjustedTarget ? 'on-track' : 'short';
}

/**
 * The equal monthly saving that grows to `amount` in `years`, compounding at
 * `annualReturnPercent` (an effective annual rate, like an IRR). Under a month
 * left, the whole amount is due now.
 */
export function monthlySavingFor(
  amount: number,
  years: number,
  annualReturnPercent: number
): number {
  if (amount <= 0) return 0;
  const months = Math.round(years * 12);
  if (months < 1) return amount;
  const monthlyRate = Math.pow(1 + annualReturnPercent / 100, 1 / 12) - 1;
  if (monthlyRate === 0) return amount / months;
  return (amount * monthlyRate) / (Math.pow(1 + monthlyRate, months) - 1);
}

/** A market price under a year old says little about the return to expect; a stated rate does. */
function expectedReturn(asset: Asset): number | undefined {
  return asset.getReturnSince() ? 0 : asset.getGrowthRate();
}

function allocatedReturn(goal: Goal, converter: CurrencyConverter): number {
  let weight = 0;
  let weighted = 0;
  for (const allocation of goal.allocations) {
    const irr = expectedReturn(allocation.asset);
    const share = ((allocation.asset.getValue() || 0) * allocation.allocationPercentage) / 100;
    const value = converter.convert(share, allocation.asset.currency, goal.currency);
    if (irr === undefined || !Number.isFinite(irr) || value <= 0) continue;
    const drift = converter.drift(allocation.asset.currency, goal.currency)?.percent ?? 0;
    weight += value;
    weighted += value * ((1 + irr / 100) * (1 + drift / 100) - 1) * 100;
  }
  return weight > 0 ? Math.max(0, weighted / weight) : 0;
}

/** Totals across every goal, in the base currency. */
export interface GoalPortfolioTotals {
  totalTargetAmount: number;
  totalInflationAdjustedTarget: number;
  totalCurrentValue: number;
  averageYearsToMaturity: number;
  currency: Currency;
  unratedCurrencies: Currency[];
}

/** Sum of each allocation's share of its asset's value today, in `currency` at today's rate. */
function allocatedValue(goal: Goal, converter: CurrencyConverter, currency: Currency): number {
  return goal.allocations.reduce((sum, allocation) => {
    const share = ((allocation.asset.getValue() || 0) * allocation.allocationPercentage) / 100;
    return sum + converter.convert(share, allocation.asset.currency, currency);
  }, 0);
}

/**
 * The allocations' value on the maturity date in the goal's currency: each asset grown at its own
 * IRR, converted at today's rate moved on by its currency's drift for the years to go.
 */
function projectedValue(goal: Goal, converter: CurrencyConverter): number {
  return goal.allocations.reduce(
    (sum, allocation) =>
      sum +
      (projectedAssetValue(allocation.asset, goal, converter) * allocation.allocationPercentage) /
        100,
    0
  );
}

/** All of one asset's value on the goal's maturity date, in the goal's currency, drift included. */
export function projectedAssetValue(
  asset: Asset,
  goal: Goal,
  converter: CurrencyConverter
): number {
  // Counts the SIP instalments still to come: a goal funded mostly by future
  // contributions otherwise reads as badly short.
  const value = asset.getValueOn(goal.maturityDate, true) || 0;
  const drift = converter.drift(asset.currency, goal.currency)?.percent ?? 0;
  return (
    converter.convert(value, asset.currency, goal.currency) *
    Math.pow(1 + drift / 100, goal.getYearsToMaturity())
  );
}

/** "GBP→INR +2.9% a year (2016–2025 averages)": the assumption a projection rests on. */
export function describeDrift(drift: CurrencyDrift): string {
  const sign = drift.percent >= 0 ? '+' : '';
  return `${drift.from}→${drift.to} ${sign}${drift.percent.toFixed(1)}% a year (${drift.firstYear}–${drift.lastYear} averages)`;
}

function driftsOf(goal: Goal, converter: CurrencyConverter): CurrencyDrift[] {
  const currencies = new Set(goal.allocations.map(allocation => allocation.asset.currency));
  return [...currencies].flatMap(currency => converter.drift(currency, goal.currency) ?? []);
}

function currenciesInUse(goals: Goal[]): Currency[] {
  return [
    ...goals.map(goal => goal.currency),
    ...goals.flatMap(goal => goal.allocations.map(allocation => allocation.asset.currency)),
  ];
}

export function computeGoalProgress(goal: Goal, converter: CurrencyConverter): GoalProgress {
  const projected = projectedValue(goal, converter);
  const targetAmount = goal.targetAmount;
  const inflationAdjustedTarget = goal.getInflationAdjustedTarget();

  const currentValue = allocatedValue(goal, converter, goal.currency);
  const shortfall = Math.max(0, inflationAdjustedTarget - projected);
  const yearsToMaturity = goal.getYearsToMaturity();
  const assumedReturn = allocatedReturn(goal, converter);

  return {
    projectedValue: projected,
    currentValue,
    targetAmount,
    inflationAdjustedTarget,
    progressPercentage:
      inflationAdjustedTarget > 0 ? (projected / inflationAdjustedTarget) * 100 : 0,
    shortfall,
    yearsToMaturity,
    assumedReturn,
    monthlyNeeded: monthlySavingFor(shortfall, yearsToMaturity, assumedReturn),
    status: goalStatus({
      currentValue,
      projectedValue: projected,
      inflationAdjustedTarget,
      yearsToMaturity,
    }),
    currency: goal.currency,
    drifts: driftsOf(goal, converter),
    unratedCurrencies: converter.getUnratedCurrencies(currenciesInUse([goal]), goal.currency),
  };
}

/** One other goal's claim on an asset: its share, and that share's value today. */
export interface GoalShare {
  goalName: string;
  percentage: number;
  /** Today's value of the share, in the currency asked for, at today's rate. */
  value: number;
}

/** Every asset's shares in the goals other than `excludeGoalId`, by asset id. */
export function sharesByAsset(
  goals: Goal[],
  excludeGoalId: number | undefined,
  converter: CurrencyConverter,
  currency: Currency
): Map<number, GoalShare[]> {
  const shares = new Map<number, GoalShare[]>();
  goals
    .filter(goal => goal.id !== excludeGoalId)
    .forEach(goal =>
      goal.allocations.forEach(({ assetId, asset, allocationPercentage }) => {
        const value = ((asset.getValue() || 0) * allocationPercentage) / 100;
        shares.set(assetId, [
          ...(shares.get(assetId) ?? []),
          {
            goalName: goal.name,
            percentage: allocationPercentage,
            value: converter.convert(value, asset.currency, currency),
          },
        ]);
      })
    );
  return shares;
}

/** Percent of an asset claimed by a goal holding `own` and by `shares`; over 100 double-counts. */
export function totalShare(own: number, shares: GoalShare[]): number {
  // Rounded so 33.33 + 33.33 + 33.34 is not over 100 by float noise.
  return Math.round((own + shares.reduce((sum, share) => sum + share.percentage, 0)) * 100) / 100;
}

/** "School 60% (₹6L), Marriage 20% (₹2L)": the other goals counting on an asset. */
export function describeShares(shares: GoalShare[], money?: (amount: number) => string): string {
  return shares
    .map(
      share =>
        `${share.goalName} ${formatShare(share.percentage)}${money ? ` (${money(share.value)})` : ''}`
    )
    .join(', ');
}

export function computeGoalPortfolioTotals(
  goals: Goal[],
  converter: CurrencyConverter
): GoalPortfolioTotals {
  const totalTargetAmount = goals.reduce(
    (sum, goal) => sum + converter.toBase(goal.targetAmount, goal.currency),
    0
  );
  const totalInflationAdjustedTarget = goals.reduce(
    (sum, goal) => sum + converter.toBase(goal.getInflationAdjustedTarget(), goal.currency),
    0
  );
  // Each asset counts once, at most all of it: Plan A and Plan B may both claim 80% of one fund.
  const claimed = new Map<number, { asset: Asset; percentage: number }>();
  goals.forEach(goal =>
    goal.allocations.forEach(({ assetId, asset, allocationPercentage }) => {
      const sum = (claimed.get(assetId)?.percentage ?? 0) + allocationPercentage;
      claimed.set(assetId, { asset, percentage: sum });
    })
  );
  const totalCurrentValue = [...claimed.values()].reduce(
    (sum, { asset, percentage }) =>
      sum +
      converter.toBase(((asset.getValue() || 0) * Math.min(percentage, 100)) / 100, asset.currency),
    0
  );

  return {
    totalTargetAmount,
    totalInflationAdjustedTarget,
    totalCurrentValue,
    averageYearsToMaturity:
      goals.length > 0
        ? goals.reduce((sum, goal) => sum + goal.getYearsToMaturity(), 0) / goals.length
        : 0,
    currency: converter.getBaseCurrency(),
    unratedCurrencies: converter.getUnratedCurrencies(currenciesInUse(goals)),
  };
}

export class GoalService {
  private readonly insightRepository = new InsightRepository();
  private readonly goalRepository: GoalRepository;
  private readonly assetGoalAllocationRepository: AllocationRepository;
  private readonly assetService: AssetService;

  constructor() {
    this.goalRepository = new GoalRepository();
    this.assetGoalAllocationRepository = new AllocationRepository();
    this.assetService = new AssetService();
  }

  public async createGoal(
    goal: IGoal,
    assetAllocations: { assetId: number; percentage: number }[] = []
  ): Promise<Goal> {
    // One transaction: a half-saved goal would be created a second time on retry.
    const createdGoal = await withTransaction(async () => {
      await this.checkAllocations(assetAllocations);
      const created = await this.goalRepository.create(goal);
      await this.createAllocations(created.id!, assetAllocations);
      return created;
    });

    return await this.toGoal(createdGoal, await this.assetsById());
  }

  /** Refuses unknown assets and shares outside (0, 100]; other goals may share the asset. */
  private async checkAllocations(
    assetAllocations: { assetId: number; percentage: number }[]
  ): Promise<void> {
    const names = await this.assetService.getAssetNames();
    const unknown = assetAllocations.find(allocation => !names.has(allocation.assetId));
    if (unknown) throw new Error(`No asset with id ${String(unknown.assetId)}`);
    const issues = validateGoalAllocations(
      assetAllocations,
      assetId => names.get(assetId) ?? `asset ${assetId}`
    );
    if (issues.length > 0) throw new Error(issues.map(issue => issue.message).join('; '));
  }

  private async createAllocations(
    goalId: number,
    assetAllocations: { assetId: number; percentage: number }[]
  ): Promise<void> {
    for (const allocation of assetAllocations) {
      await this.assetGoalAllocationRepository.create({
        id: undefined,
        goalId,
        assetId: allocation.assetId,
        allocationPercentage: allocation.percentage,
      });
    }
  }

  /** Every asset once, by id: goals share assets, and each load reads its transactions too. */
  private async assetsById(): Promise<Map<number | undefined, Asset>> {
    return new Map((await this.assetService.getAssets()).map(asset => [asset.id, asset]));
  }

  private async toGoal(data: IGoal, assets: Map<number | undefined, Asset>): Promise<Goal> {
    const allocationRecords = await this.assetGoalAllocationRepository.getByGoalId(data.id!);
    const allocations = allocationRecords.flatMap(allocation => {
      const asset = assets.get(allocation.assetId);
      // Older data can hold allocations of deleted assets. Skipped, not removed: a read never writes.
      if (!asset) return [];
      return [new Allocation({ ...allocation, goalId: data.id!, asset })];
    });
    return new Goal({
      ...data,
      assetAllocations: allocations.flat(),
      createdAt: data.createdAt || new Date(),
    });
  }

  public async deleteGoal(goalId: number): Promise<void> {
    await withTransaction(async () => {
      await this.assetGoalAllocationRepository.deleteByGoal(goalId);
      await this.goalRepository.delete(goalId);
      await this.insightRepository.deleteBySubject('goal', goalId);
    });
  }

  /** A goal's stored allocation rows, as saved (assets since deleted included). */
  public async getAllocations(goalId: number) {
    return this.assetGoalAllocationRepository.getByGoalId(goalId);
  }

  /** `loaded`: every asset, from a caller that already has them. */
  public async getAllGoals(loaded?: Asset[]): Promise<Goal[]> {
    const [goals, assets] = await Promise.all([
      this.goalRepository.getAll(),
      loaded ? new Map(loaded.map(asset => [asset.id, asset])) : this.assetsById(),
    ]);
    return await Promise.all(goals.map(goal => this.toGoal(goal, assets)));
  }

  public async updateGoal(
    goalId: number,
    goalData: IGoal,
    assetAllocations: { assetId: number; percentage: number }[] = []
  ): Promise<Goal> {
    const updatedGoal: IGoal = {
      ...goalData,
      id: goalId,
      createdAt: goalData.createdAt || new Date(),
    };

    const goal = await withTransaction(async () => {
      await this.checkAllocations(assetAllocations);
      const saved = await this.goalRepository.update(updatedGoal);
      // Delete existing allocations and create new ones
      await this.assetGoalAllocationRepository.deleteByGoal(goalId);
      await this.createAllocations(goalId, assetAllocations);
      return saved;
    });

    return await this.toGoal(goal, await this.assetsById());
  }
}
