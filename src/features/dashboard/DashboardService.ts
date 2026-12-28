import {
  Asset,
  AssetService,
  Goal,
  AllocationDrift,
  AssetClassData,
  computeAllocationDrift,
  computeAssetClassData,
  computeAssetPortfolioTotals,
  computeExcludedValue,
  AllocationPolicyService,
  GoalService,
  GoalStatus,
  computeGoalProgress,
  MonthlyInvestmentData,
  TimelineData,
  averageMonthlyInvestment,
  computeMonthlyInvestmentData,
  computeTimelineData,
} from '@/features/wealth';
import { Loan, LoanService } from '@/features/loan';
import { Currency } from '@/shared/Currency';
import { CurrencyService } from '@/platform/CurrencyService';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { Logger } from '@/shared/Logger';
import { IRRCalculator } from '@/shared/IRRCalculator';
import { addUtcDays, utcMonthStart, utcToday } from '@/shared/DateUtils';
import { ICategoryTarget } from '@/shared/Settings';
import {
  Expense,
  ExpenseService,
  computeExpenseBreakdown,
  MonthlyExpense,
} from '@/features/expense';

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
      amount: converter.toBase(investment.getCashFlow(), asset.currency, investment.date),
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
  const portfolio = computeAssetPortfolioTotals(assets, converter);

  const totalLoanAmount = loans.reduce(
    (total, loan) => total + converter.toBase(outstandingAmount(loan), loan.currency),
    0
  );

  const totalWealth = portfolio.totalValue - totalLoanAmount;

  return {
    totalWealth,
    totalAssetValue: portfolio.totalValue,
    totalLoanAmount,
    totalInvestedAmount: portfolio.totalInvested,
    totalReceivedAmount: portfolio.totalReceived,
    // Growth on what was received counts as built: holding it was the user's call.
    selfBuiltWealth: totalWealth - portfolio.totalReceived,
    totalProfitLoss: portfolio.totalProfitLoss,
    profitLossPercentage: portfolio.totalProfitLossPercentage,
    portfolioIRR: computePortfolioIRR(assets, converter),
    currency: converter.getBaseCurrency(),
    unratedCurrencies: converter.getUnratedCurrencies(currenciesInUse(assets, loans)),
  };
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
    averageMonthlyInvestment: averageMonthlyInvestment(investment),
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

/** Per currency, the year of its oldest transaction, expense or loan: how far back rates matter. */
function firstUseYears(
  assets: Asset[],
  loans: Loan[],
  expenses: Expense[]
): Partial<Record<Currency, number>> {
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

  public async getFirstUseYears(): Promise<Partial<Record<Currency, number>>> {
    const [assets, loans, expenses] = await Promise.all([
      this.assetService.getAssets(),
      this.loanService.getLoans(),
      this.expenseService.getExpenses(),
    ]);
    return firstUseYears(assets, loans, expenses);
  }

  public async getDashboard(converter: CurrencyConverter): Promise<Dashboard> {
    const loadingAssets = this.assetService.getAssets();
    const [assets, loans, goals, monthlyExpenses, targets] = await Promise.all([
      loadingAssets,
      this.loanService.getLoans(),
      loadingAssets.then(loaded => this.goalService.getAllGoals(loaded)),
      this.expenseService.getMonthlyExpenses(),
      this.allocationPolicyService.getTargetAllocation(),
    ]);
    const expenses = monthlyExpenses.flatMap(month => month.expenses);
    const rateGaps = await this.currencyService.getRecentRateGaps(
      firstUseYears(assets, loans, expenses)
    );
    return {
      ...computeDashboard({ assets, loans, goals, monthlyExpenses, targets }, converter),
      rateGaps,
    };
  }
}
