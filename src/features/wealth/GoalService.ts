import { Asset } from './Asset';
import { withTransaction } from '@/platform/database';
import { AllocationRepository } from './AllocationRepository';
import { GoalRepository } from './GoalRepository';
import { Currency } from '@/shared/Currency';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { Allocation } from './Allocation';
import { Goal, IGoal } from './Goal';
import { AssetService } from './AssetService';
import { validateGoalAllocations } from './EntityValidators';
import { ValueModel } from './ValueModel';
import { addUtcYears, utcToday } from '@/shared/DateUtils';

/**
 * Progress for one goal, every figure in the base currency.
 *
 * A goal's target is authored in its own currency while the assets funding it
 * each carry theirs, so both sides convert before they are compared.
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
   * own IRR, weighted by what each contributes today, floored at 0. Their own
   * record rather than a house figure, and shown beside `monthlyNeeded` so the
   * assumption is never hidden. A market-priced asset younger than a year counts
   * at 0: one hot first year is not a record.
   */
  assumedReturn: number;
  /** Monthly saving that closes `shortfall` by the maturity date at `assumedReturn`. */
  monthlyNeeded: number;
  status: GoalStatus;
  currency: Currency;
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
function expectedReturn(asset: Asset, today: Date): number | undefined {
  const first = asset.getTransactions().at(-1)?.date;
  const young = first === undefined || addUtcYears(first, 1) > today;
  return asset.valueModel === ValueModel.MARKET_BASED && young ? 0 : asset.getIRR();
}

function allocatedReturn(goal: Goal, converter: CurrencyConverter): number {
  const today = utcToday();
  let weight = 0;
  let weighted = 0;
  for (const allocation of goal.allocations) {
    const irr = expectedReturn(allocation.asset, today);
    const share = ((allocation.asset.getValue() || 0) * allocation.allocationPercentage) / 100;
    const value = converter.toBase(share, allocation.asset.currency);
    if (irr === undefined || !Number.isFinite(irr) || value <= 0) continue;
    weight += value;
    weighted += value * irr;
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

/** Sum of each allocation's share of its asset's value, converted to base. */
function allocatedValue(goal: Goal, converter: CurrencyConverter, on?: Date): number {
  return goal.allocations.reduce((sum, allocation) => {
    // A projection counts the SIP instalments still to come before `on`: a goal
    // funded mostly by future contributions otherwise reads as badly short.
    const assetValue =
      (on ? allocation.asset.getValueOn(on, true) : allocation.asset.getValue()) || 0;
    const share = (assetValue * allocation.allocationPercentage) / 100;
    return sum + converter.toBase(share, allocation.asset.currency);
  }, 0);
}

function currenciesInUse(goals: Goal[]): Currency[] {
  return [
    ...goals.map(goal => goal.currency),
    ...goals.flatMap(goal => goal.allocations.map(allocation => allocation.asset.currency)),
  ];
}

export function computeGoalProgress(goal: Goal, converter: CurrencyConverter): GoalProgress {
  const projectedValue = allocatedValue(goal, converter, goal.maturityDate);
  const targetAmount = converter.toBase(goal.targetAmount, goal.currency);
  const inflationAdjustedTarget = converter.toBase(
    goal.getInflationAdjustedTarget(),
    goal.currency
  );

  const currentValue = allocatedValue(goal, converter);
  const shortfall = Math.max(0, inflationAdjustedTarget - projectedValue);
  const yearsToMaturity = goal.getYearsToMaturity();
  const assumedReturn = allocatedReturn(goal, converter);

  return {
    projectedValue,
    currentValue,
    targetAmount,
    inflationAdjustedTarget,
    progressPercentage:
      inflationAdjustedTarget > 0 ? (projectedValue / inflationAdjustedTarget) * 100 : 0,
    shortfall,
    yearsToMaturity,
    assumedReturn,
    monthlyNeeded: monthlySavingFor(shortfall, yearsToMaturity, assumedReturn),
    status: goalStatus({ currentValue, projectedValue, inflationAdjustedTarget, yearsToMaturity }),
    currency: converter.getBaseCurrency(),
    unratedCurrencies: converter.getUnratedCurrencies(currenciesInUse([goal])),
  };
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
  const totalCurrentValue = goals.reduce((sum, goal) => sum + allocatedValue(goal, converter), 0);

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
      await this.checkAllocations(undefined, assetAllocations);
      const created = await this.goalRepository.create(goal);
      await this.createAllocations(created.id!, assetAllocations);
      return created;
    });

    return await this.toGoal(createdGoal, await this.assetsById());
  }

  /** Refuses allocations that would claim more than all of an asset across goals. */
  private async checkAllocations(
    goalId: number | undefined,
    assetAllocations: { assetId: number; percentage: number }[]
  ): Promise<void> {
    const others = (await this.assetGoalAllocationRepository.getAll()).filter(
      allocation => allocation.goalId !== goalId
    );
    const names = await this.assetService.getAssetNames();
    const unknown = assetAllocations.find(allocation => !names.has(allocation.assetId));
    if (unknown) throw new Error(`No asset with id ${String(unknown.assetId)}`);
    const issues = validateGoalAllocations(
      assetAllocations,
      others,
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
    });
  }

  /** A goal's stored allocation rows, as saved (assets since deleted included). */
  public async getAllocations(goalId: number) {
    return this.assetGoalAllocationRepository.getByGoalId(goalId);
  }

  public async getAllGoals(): Promise<Goal[]> {
    const [goals, assets] = await Promise.all([this.goalRepository.getAll(), this.assetsById()]);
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
      await this.checkAllocations(goalId, assetAllocations);
      const saved = await this.goalRepository.update(updatedGoal);
      // Delete existing allocations and create new ones
      await this.assetGoalAllocationRepository.deleteByGoal(goalId);
      await this.createAllocations(goalId, assetAllocations);
      return saved;
    });

    return await this.toGoal(goal, await this.assetsById());
  }
}
