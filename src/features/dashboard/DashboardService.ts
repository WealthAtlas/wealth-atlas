import {
  Asset,
  AssetService,
  Goal,
  AllocationDrift,
  AssetClassData,
  computeAllocationDrift,
  computeAssetClassData,
  computeExcludedValue,
  AllocationPolicyService,
  GoalService,
  GoalStatus,
  computeGoalProgress,
} from '@/features/wealth';
import { Loan, LoanService } from '@/features/loan';
import { Currency } from '@/shared/Currency';
import { CurrencyService } from '@/platform/CurrencyService';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { Logger } from '@/shared/Logger';
import { IRRCalculator } from '@/shared/IRRCalculator';
import { addUtcDays, addUtcMonths, monthKey, utcMonthStart, utcToday } from '@/shared/DateUtils';
import { ICategoryTarget } from '@/shared/Settings';
import { ExpenseService, computeExpenseBreakdown, MonthlyExpense } from '@/features/expense';

// Moved beside the drift that is measured from it; re-exported for existing callers.
export { computeAssetClassData };
export type { AssetClassData };

/**
 * Every figure here is in the base currency. Each asset and loan converts from
 * its own currency at a single rate, so ratios within one holding survive the
 * conversion untouched — see `CurrencyConverter`.
 */
export interface DashboardMetrics {
  totalWealth: number;
  totalAssetValue: number;
  totalLoanAmount: number;
  totalInvestedAmount: number;
  /** Gifted or inherited, at its value on the day it came; not part of `totalInvestedAmount`. */
  totalReceivedAmount: number;
  /** Net worth less what was received: what the user's own money and its growth account for. */
  selfBuiltWealth: number;
  totalProfitLoss: number;
  profitLossPercentage: number;
  /** Annualised return, percent, across every asset's cash flows: see `computePortfolioIRR`. */
  portfolioIRR: number;
  currency: Currency;
  /**
   * Currencies in use that have no rate configured. Their holdings contributed 0
   * to every figure above, so the UI must say so: a zeroed loan quietly
   * *inflates* net worth, which reads as good news rather than as an error.
   */
  unratedCurrencies: Currency[];
}

export interface MonthlyInvestmentData {
  month: string;
  amount: number;
  date: Date;
}

export interface TimelineData {
  date: Date;
  investedAmount: number;
  assetValue: number;
  cumulativeInvested: number;
  cumulativeValue: number;
}

/** Outstanding principal, or the full principal if the schedule cannot be read. */
function outstandingAmount(loan: Loan): number {
  try {
    return loan.getOutstandingPrincipal();
  } catch (error) {
    Logger.error(`Failed to calculate outstanding principal for loan ${loan.id}: ${error}`);
    Logger.warn(
      `Failed to calculate outstanding principal for loan ${loan.id}, using principal amount`
    );
    return loan.principalAmount;
  }
}

function currenciesInUse(assets: Asset[], loans: Loan[]): Currency[] {
  return [...assets.map(asset => asset.currency), ...loans.map(loan => loan.currency)];
}

/**
 * One XIRR across the whole portfolio, in the base currency: every recorded
 * transaction up to `today` as a flow, and the assets' total value today as the
 * closing one.
 */
export function computePortfolioIRR(
  assets: Asset[],
  converter: CurrencyConverter,
  today: Date = utcToday()
): number {
  const transactions = assets.flatMap(asset =>
    asset.getInvestments(today, false).map(investment => ({
      date: investment.date,
      amount: converter.toBase(investment.getSignedAmount(), asset.currency, investment.date),
    }))
  );
  const value = assets.reduce(
    (total, asset) => total + converter.toBase(asset.getValueOn(today) || 0, asset.currency),
    0
  );
  return IRRCalculator.getInstance().calculateIRR({ transactions, value, valueUpdatedOn: today });
}

export function computeDashboardMetrics(
  assets: Asset[],
  loans: Loan[],
  converter: CurrencyConverter
): DashboardMetrics {
  const totalAssetValue = assets.reduce(
    (total, asset) => total + converter.toBase(asset.getValue() || 0, asset.currency),
    0
  );

  const totalInvestedAmount = assets.reduce(
    (total, asset) => total + asset.getTotalInvestedAmount(undefined, false, converter),
    0
  );

  const totalLoanAmount = loans.reduce(
    (total, loan) => total + converter.toBase(outstandingAmount(loan), loan.currency),
    0
  );

  const totalReceivedAmount = assets.reduce(
    (total, asset) => total + asset.getTotalReceivedAmount(undefined, false, converter),
    0
  );

  const totalWealth = totalAssetValue - totalLoanAmount;
  const costBasis = totalInvestedAmount + totalReceivedAmount;
  const totalProfitLoss = totalAssetValue - costBasis;
  const profitLossPercentage = costBasis > 0 ? (totalProfitLoss / costBasis) * 100 : 0;

  return {
    totalWealth,
    totalAssetValue,
    totalLoanAmount,
    totalInvestedAmount,
    totalReceivedAmount,
    // Growth on what was received counts as built: holding it was the user's call.
    selfBuiltWealth: totalWealth - totalReceivedAmount,
    totalProfitLoss,
    profitLossPercentage,
    portfolioIRR: computePortfolioIRR(assets, converter),
    currency: converter.getBaseCurrency(),
    unratedCurrencies: converter.getUnratedCurrencies(currenciesInUse(assets, loans)),
  };
}

/**
 * Net invested per month, every month from the first transaction to `today`'s.
 * A month with no transaction is a real zero, not a gap: it shows the pause and
 * the average counts it.
 */
export function computeMonthlyInvestmentData(
  assets: Asset[],
  converter: CurrencyConverter,
  today: Date = utcToday()
): MonthlyInvestmentData[] {
  const monthlyMap = new Map<string, number>();

  assets.forEach(asset => {
    asset.getInvestments(today, false).forEach(investment => {
      // A gift is not a month's saving; the timeline still counts it as capital in.
      if (investment.isReceived()) return;
      const key = monthKey(investment.date);
      // Net flow: a sell takes money out of the month, as in the timeline.
      const amount = converter.toBase(
        investment.getSignedAmount(),
        asset.currency,
        investment.date
      );
      monthlyMap.set(key, (monthlyMap.get(key) || 0) + amount);
    });
  });

  const months: MonthlyInvestmentData[] = [];
  const first = [...monthlyMap.keys()].sort()[0];
  if (!first) return months;
  for (let date = new Date(`${first}-01T00:00:00Z`); date <= today; date = addUtcMonths(date, 1)) {
    const month = date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
    months.push({ month, amount: monthlyMap.get(monthKey(date)) ?? 0, date });
  }
  return months;
}

/**
 * Net capital deployed against the modelled value, one point per month from the
 * first transaction to `today`: the last day of each month, and `today` for the
 * current one so the line ends at what the holdings are worth now. A month with
 * no transaction still gets a point, because the value keeps growing through it.
 *
 * Monthly, not per transaction: the value is a back-projection at one IRR (see
 * `calculateAssetValueAtDate`), so day-level readings promise precision it lacks.
 */
export function computeTimelineData(
  assets: Asset[],
  converter: CurrencyConverter,
  today: Date = utcToday()
): TimelineData[] {
  // Each investment carries its own asset's currency until converted — the
  // amount alone is not comparable.
  //
  // The amount is signed (`getSignedAmount`), not `getTotalAmount`: totals are
  // stored positive and the direction lives in `type`, so summing the raw totals
  // makes a sell *add* to the money put in.
  const monthlyInvested = new Map<string, number>();

  assets.forEach(asset => {
    asset.getInvestments(today, false).forEach(investment => {
      const key = monthKey(investment.date);
      const amount = converter.toBase(
        investment.getSignedAmount(),
        asset.currency,
        investment.date
      );
      monthlyInvested.set(key, (monthlyInvested.get(key) || 0) + amount);
    });
  });

  const timelineData: TimelineData[] = [];
  const first = [...monthlyInvested.keys()].sort()[0];
  if (!first) return timelineData;

  for (
    let start = new Date(`${first}-01T00:00:00Z`);
    start <= today;
    start = addUtcMonths(start, 1)
  ) {
    const monthEnd = addUtcDays(addUtcMonths(start, 1), -1);
    const date = monthEnd < today ? monthEnd : today;
    const investedAmount = monthlyInvested.get(monthKey(start)) ?? 0;
    // The line is the cost of what was held on `date`, the same figure as Invested
    // (plus received, so the value line does not jump on the day something is
    // received): a sell removes the cost of the units sold, not its proceeds.
    const cumulativeInvested = assets.reduce(
      (total, asset) =>
        total +
        asset.getTotalInvestedAmount(date, false, converter) +
        asset.getTotalReceivedAmount(date, false, converter),
      0
    );
    const assetValue = calculateAssetValueAtDate(assets, date, converter);
    timelineData.push({
      date,
      investedAmount,
      assetValue,
      cumulativeInvested,
      cumulativeValue: assetValue,
    });
  }

  return timelineData;
}

/**
 * `getValueOn` is already the value *as of* `date` — it grows only the
 * transactions dated on or before `date` at the asset's IRR. Scaling it by the
 * share of quantity held by then (what the removed `getWeightedValueOn` did)
 * discounted it a second time, crushing every point except the last toward zero
 * and drawing invested above value for years. See `computeTimelineData`'s test.
 *
 * Without stored year-end values the curve is a back-projection from a single IRR
 * fitted to today's value, so it is smooth and, for an asset with a positive IRR,
 * never dips below the invested line. With them it passes through each stored
 * year (`Asset.getValueOn`), and a real fall shows.
 */
function calculateAssetValueAtDate(
  assets: Asset[],
  date: Date,
  converter: CurrencyConverter
): number {
  return assets.reduce((total, asset) => {
    try {
      // At the rate of `date`'s year: the value is the own-currency back-projection.
      const value = asset.getValueOn(date);
      return total + converter.toBase(value || 0, asset.currency, date);
    } catch (error) {
      Logger.error(`Failed to calculate asset value for ${asset.name} at ${date}: ${error}`);
      // If calculation fails, return 0 for this asset at this date
      return total;
    }
  }, 0);
}

export interface UpcomingInstalment {
  date: Date;
  kind: 'sip' | 'emi';
  /** The asset (SIP) or loan (EMI) it belongs to. */
  ownerId: number;
  towards: string;
  /** In the owner's own currency: a due amount is what will actually leave the account. */
  amount: number;
  currency: Currency;
}

/** SIP instalments and EMIs falling due from `from` to `till`, inclusive, soonest first. */
export function computeUpcomingInstalments(
  assets: Asset[],
  loans: Loan[],
  from: Date,
  till: Date
): UpcomingInstalment[] {
  const sips = assets.flatMap(asset =>
    asset.getSIPs().flatMap(sip =>
      sip.getPendingOccurrences(till).map((occurrence): UpcomingInstalment => ({
        date: occurrence.date,
        kind: 'sip',
        ownerId: asset.id!,
        towards: asset.name,
        amount: occurrence.totalAmount,
        currency: asset.currency,
      }))
    )
  );
  const emis = loans.flatMap(loan =>
    loan.emis.flatMap(emi =>
      emi.getPendingOccurrences(till).map((occurrence): UpcomingInstalment => ({
        date: occurrence.date,
        kind: 'emi',
        ownerId: loan.id!,
        towards: loan.name,
        amount: occurrence.amount,
        currency: loan.currency,
      }))
    )
  );
  return [...sips, ...emis]
    .filter(instalment => instalment.date >= from)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
}

export const UPCOMING_DAYS = 30;

export interface DashboardInput {
  assets: Asset[];
  loans: Loan[];
  goals: Goal[];
  monthlyExpenses: MonthlyExpense[];
  targets: ICategoryTarget[];
}

export interface Dashboard {
  metrics: DashboardMetrics;
  /** The last twelve months. */
  monthlyInvestment: MonthlyInvestmentData[];
  /** Over every month on record, not just the twelve shown. */
  averageMonthlyInvestment: number;
  /** By asset class, over the holdings that count toward allocation. */
  categories: AssetClassData[];
  /** What the holdings kept out of allocation (land, jewellery) are worth, in base currency. */
  excludedFromAllocation: number;
  timeline: TimelineData[];
  upcoming: UpcomingInstalment[];
  /** Loans with instalments due before today that no payment covers. */
  overdueLoans: { id: number; name: string; count: number }[];
  /**
   * Undefined until the user sets a target allocation: no target is not the
   * same as being on target, so there is nothing to draw against.
   */
  drift: AllocationDrift | undefined;
  /** Soonest first. */
  goals: { id: number; name: string; status: GoalStatus; progressPercentage: number }[];
  /**
   * Calendar month to date, in the primary currency; undefined when nothing is recorded.
   * `unratedCurrencies` counted as zero.
   */
  spendingThisMonth:
    { currency: Currency; total: number; unratedCurrencies: Currency[] } | undefined;
  /** Currencies in use missing last closed year's average or today's rate (`CurrencyService`). */
  rateGaps: { year: number; lastYear: Currency[]; today: Currency[] };
}

function spendingSince(
  monthlyExpenses: MonthlyExpense[],
  converter: CurrencyConverter,
  from: Date
): Dashboard['spendingThisMonth'] {
  const { currency, total, unratedCurrencies, expenseCount } = computeExpenseBreakdown(
    monthlyExpenses,
    converter,
    { from }
  );
  return expenseCount > 0 ? { currency, total, unratedCurrencies } : undefined;
}

/** Every dashboard figure from one set of loaded entities. */
export function computeDashboard(
  input: DashboardInput,
  converter: CurrencyConverter,
  today: Date = utcToday()
): Omit<Dashboard, 'rateGaps'> {
  const { assets, loans, goals, monthlyExpenses, targets } = input;
  const investment = computeMonthlyInvestmentData(assets, converter, today);
  return {
    metrics: computeDashboardMetrics(assets, loans, converter),
    monthlyInvestment: investment.slice(-12),
    averageMonthlyInvestment: investment.length
      ? investment.reduce((sum, item) => sum + item.amount, 0) / investment.length
      : 0,
    categories: computeAssetClassData(
      assets.filter(asset => !asset.excludeFromAllocation),
      converter
    ),
    excludedFromAllocation: computeExcludedValue(assets, converter),
    timeline: computeTimelineData(assets, converter),
    upcoming: computeUpcomingInstalments(assets, loans, today, addUtcDays(today, UPCOMING_DAYS)),
    overdueLoans: loans
      .map(loan => ({ id: loan.id!, name: loan.name, count: loan.getOverduePaymentsCount() }))
      .filter(loan => loan.count > 0),
    drift: targets.length > 0 ? computeAllocationDrift(assets, targets, converter) : undefined,
    goals: [...goals]
      .sort((a, b) => a.maturityDate.getTime() - b.maturityDate.getTime())
      .map(goal => {
        const progress = computeGoalProgress(goal, converter);
        return {
          id: goal.id!,
          name: goal.name,
          status: progress.status,
          progressPercentage: progress.progressPercentage,
        };
      }),
    spendingThisMonth: spendingSince(monthlyExpenses, converter, utcMonthStart(today)),
  };
}

/**
 * Loads every entity the dashboard reads once, in parallel, and hands them to
 * `computeDashboard`. The converter comes from the caller so a single render
 * shares one set of rates.
 */
export class DashboardService {
  private readonly assetService = new AssetService();
  private readonly loanService = new LoanService();
  private readonly goalService = new GoalService();
  private readonly expenseService = new ExpenseService();
  private readonly allocationPolicyService = new AllocationPolicyService();
  private readonly currencyService = new CurrencyService();

  /** Per currency, the year of its oldest transaction, expense or loan: how far back rates matter. */
  public async getFirstUseYears(): Promise<Partial<Record<Currency, number>>> {
    const [assets, loans, expenses] = await Promise.all([
      this.assetService.getAssets(),
      this.loanService.getLoans(),
      this.expenseService.getExpenses(),
    ]);
    const first: Partial<Record<Currency, number>> = {};
    const note = (currency: Currency, date: Date) => {
      const year = date.getUTCFullYear();
      first[currency] = Math.min(year, first[currency] ?? year);
    };
    for (const asset of assets) {
      for (const tx of asset.getInvestments(utcToday(), false)) note(asset.currency, tx.date);
    }
    for (const expense of expenses) note(expense.currency, expense.date);
    for (const loan of loans) note(loan.currency, loan.startDate);
    return first;
  }

  public async getDashboard(converter: CurrencyConverter): Promise<Dashboard> {
    const [assets, loans, goals, monthlyExpenses, targets] = await Promise.all([
      this.assetService.getAssets(),
      this.loanService.getLoans(),
      this.goalService.getAllGoals(),
      this.expenseService.getMonthlyExpenses(),
      this.allocationPolicyService.getTargetAllocation(),
    ]);
    const rateGaps = await this.currencyService.getRecentRateGaps(await this.getFirstUseYears());
    return {
      ...computeDashboard({ assets, loans, goals, monthlyExpenses, targets }, converter),
      rateGaps,
    };
  }
}
