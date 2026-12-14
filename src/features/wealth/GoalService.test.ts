import { describe, expect, it } from 'vitest';
import { Asset, IAsset } from './Asset';
import { Investment, InvestmentType } from './Investment';
import { ValueModel } from './ValueModel';
import { Allocation } from './Allocation';
import { Goal } from './Goal';
import { SIP } from './SIP';
import { Frequency } from '@/shared/Frequency';
import { Currency } from '@/shared/Currency';
import { addUtcMonths, utcToday } from '@/shared/DateUtils';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import {
  computeGoalPortfolioTotals,
  computeGoalProgress,
  goalStatus,
  monthlySavingFor,
  sharesByAsset,
} from './GoalService';

const USD_RATE = 88;

function converter(rates: Partial<Record<Currency, number>> = {}): CurrencyConverter {
  return new CurrencyConverter(
    Currency.INR,
    new Map(Object.entries(rates) as [Currency, number][])
  );
}

/**
 * A maturity-based asset is used throughout: its value is pinned to a stated
 * maturity amount and date, so `getValueOn` is stable rather than dependent on
 * a market rate or on how long the test suite has been running.
 */
const ASSET: IAsset = {
  id: 1,
  name: 'Test Asset',
  description: '',
  category: 'Debt',
  currency: Currency.INR,
  valueModel: ValueModel.MATURITY_BASED,
  interestRate: undefined,
  maturityDate: new Date('2030-01-01'),
  maturityAmount: 200000,
  manualValue: undefined,
  manualValueUpdatedAt: undefined,
  script: undefined,
  scriptValue: undefined,
  scriptValueUpdatedAt: undefined,
};

function asset(overrides: Partial<IAsset> = {}): Asset {
  return new Asset({
    ...ASSET,
    ...overrides,
    investments: [
      new Investment({
        id: undefined,
        assetId: 1,
        type: InvestmentType.BUY,
        quantity: 1,
        totalAmount: 100000,
        date: new Date('2020-01-01'),
      }),
    ],
    sips: [],
  });
}

function goal(
  overrides: {
    id?: number;
    name?: string;
    targetAmount?: number;
    currency?: Currency;
    inflationRate?: number;
    maturityDate?: Date;
    allocations?: { asset: Asset; percentage: number }[];
  } = {}
): Goal {
  const {
    id = 1,
    name = 'Test Goal',
    targetAmount = 100000,
    currency = Currency.INR,
    inflationRate = 0,
    maturityDate = new Date('2030-01-01'),
    allocations = [{ asset: asset(), percentage: 100 }],
  } = overrides;

  return new Goal({
    id,
    name,
    targetAmount,
    maturityDate,
    inflationRate,
    currency,
    createdAt: new Date('2020-01-01'),
    assetAllocations: allocations.map(
      (allocation, index) =>
        new Allocation({
          id: index + 1,
          assetId: allocation.asset.id!,
          goalId: id,
          allocationPercentage: allocation.percentage,
          asset: allocation.asset,
        })
    ),
  });
}

describe('computeGoalProgress', () => {
  it('measures the projected value at maturity against the target', () => {
    const progress = computeGoalProgress(
      goal({ targetAmount: 200000, maturityDate: new Date('2030-01-01') }),
      converter()
    );

    // The asset matures at 200,000 on the same date, fully allocated. Maturity
    // value is reached by discounting at a solved IRR, so it lands within the
    // solver's tolerance rather than exactly on the stated amount.
    expect(progress.projectedValue).toBeCloseTo(200000, -2);
    expect(progress.targetAmount).toBe(200000);
    expect(progress.progressPercentage).toBeCloseTo(100, 1);
    expect(progress.shortfall).toBe(0);
  });

  it('counts only the allocated percentage of an asset', () => {
    const progress = computeGoalProgress(
      goal({ targetAmount: 200000, allocations: [{ asset: asset(), percentage: 25 }] }),
      converter()
    );

    expect(progress.projectedValue).toBeCloseTo(50000, -2);
    expect(progress.progressPercentage).toBeCloseTo(25, 1);
    expect(progress.shortfall).toBeCloseTo(150000, -2);
  });

  it('inflates the target and reports the shortfall against the inflated figure', () => {
    const progress = computeGoalProgress(
      goal({ targetAmount: 100000, inflationRate: 0.06 }),
      converter()
    );

    expect(progress.targetAmount).toBe(100000);
    expect(progress.inflationAdjustedTarget).toBeGreaterThan(100000);
    // Progress is measured against the inflated target, not the nominal one.
    expect(progress.progressPercentage).toBeLessThan(200);
    expect(progress.shortfall).toBe(
      Math.max(0, progress.inflationAdjustedTarget - progress.projectedValue)
    );
  });

  it('reports a value today alongside the projected one', () => {
    const progress = computeGoalProgress(goal(), converter());

    // The asset accrues toward maturity, so today's value is the lower of the two.
    expect(progress.currentValue).toBeGreaterThan(0);
    expect(progress.currentValue).toBeLessThan(progress.projectedValue);
  });

  it('reports a goal in its own currency, converting the assets that fund it', () => {
    const progress = computeGoalProgress(
      goal({ targetAmount: 1000, currency: Currency.USD }),
      converter({ [Currency.USD]: USD_RATE })
    );

    expect(progress.targetAmount).toBe(1000);
    expect(progress.currency).toBe(Currency.USD);
    expect(progress.currentValue).toBeCloseTo(asset().getValue()! / USD_RATE, 1);
    expect(progress.unratedCurrencies).toEqual([]);
  });

  it('names an unrated currency rather than reporting a silently wrong value', () => {
    const progress = computeGoalProgress(
      goal({ targetAmount: 1000, currency: Currency.USD }),
      converter()
    );

    expect(progress.targetAmount).toBe(1000);
    expect(progress.projectedValue).toBe(0);
    expect(progress.unratedCurrencies).toEqual([Currency.USD]);
  });

  it('projects the SIP instalments still to come before maturity', () => {
    // No interest, so the projection is exactly the money paid in: twelve
    // future instalments of 1,000 and nothing recorded yet.
    const sipFunded = new Asset({
      ...ASSET,
      valueModel: ValueModel.FIXED_INCOME,
      interestRate: 0,
      maturityDate: new Date('2031-01-01'),
      maturityAmount: undefined,
      investments: [],
      sips: [
        new SIP({
          id: 1,
          assetId: 1,
          price: 1000,
          frequency: Frequency.MONTHLY,
          startDate: new Date('2029-01-01'),
          endDate: new Date('2029-12-01'),
        }),
      ],
    });

    const progress = computeGoalProgress(
      goal({ targetAmount: 12000, allocations: [{ asset: sipFunded, percentage: 100 }] }),
      converter()
    );

    expect(progress.projectedValue).toBeCloseTo(12000, 0);
    expect(progress.currentValue).toBe(0);
  });

  it('reports zero progress for a goal with no allocations', () => {
    const progress = computeGoalProgress(goal({ allocations: [] }), converter());

    expect(progress.projectedValue).toBe(0);
    expect(progress.currentValue).toBe(0);
    expect(progress.progressPercentage).toBe(0);
    expect(progress.shortfall).toBe(progress.inflationAdjustedTarget);
  });
});

describe('computeGoalPortfolioTotals', () => {
  it('returns zeroed totals for no goals', () => {
    const totals = computeGoalPortfolioTotals([], converter());

    expect(totals.totalTargetAmount).toBe(0);
    expect(totals.totalCurrentValue).toBe(0);
    expect(totals.averageYearsToMaturity).toBe(0);
  });

  it('sums targets across goals', () => {
    const totals = computeGoalPortfolioTotals(
      [goal({ targetAmount: 100000 }), goal({ targetAmount: 250000 })],
      converter()
    );

    expect(totals.totalTargetAmount).toBe(350000);
    expect(totals.currency).toBe(Currency.INR);
  });

  it('totals what the allocations are worth today, not at maturity', () => {
    const single = goal();
    const totals = computeGoalPortfolioTotals([single], converter());

    expect(totals.totalCurrentValue).toBeCloseTo(
      computeGoalProgress(single, converter()).currentValue,
      2
    );
  });

  it('counts an asset shared past 100% once, and shares under 100% in full', () => {
    const fund = asset();
    const value = fund.getValue()!;
    const twoGoals = (first: number, second: number) =>
      computeGoalPortfolioTotals(
        [
          goal({ id: 1, allocations: [{ asset: fund, percentage: first }] }),
          goal({ id: 2, allocations: [{ asset: fund, percentage: second }] }),
        ],
        converter()
      ).totalCurrentValue;

    expect(twoGoals(80, 80)).toBeCloseTo(value, 0);
    expect(twoGoals(30, 40)).toBeCloseTo(value * 0.7, 0);
  });

  it('averages years to maturity across goals', () => {
    const totals = computeGoalPortfolioTotals(
      [
        goal({ maturityDate: new Date('2030-01-01') }),
        goal({ maturityDate: new Date('2028-01-01') }),
      ],
      converter()
    );

    expect(totals.averageYearsToMaturity).toBeGreaterThan(0);
  });

  it('collects unrated currencies from goals and their allocated assets', () => {
    const totals = computeGoalPortfolioTotals(
      [goal({ allocations: [{ asset: asset({ currency: Currency.USD }), percentage: 100 }] })],
      converter()
    );

    expect(totals.unratedCurrencies).toEqual([Currency.USD]);
  });
});

describe('monthlySavingFor', () => {
  it('spreads the amount evenly with no growth', () => {
    expect(monthlySavingFor(12000, 1, 0)).toBeCloseTo(1000, 6);
  });

  it('needs less each month when the savings grow', () => {
    // 12% effective a year is r = 1.12^(1/12) − 1 = 0.94888% a month; twelve deposits
    // grow by ((1 + r)^12 − 1) / r = 0.12 / r = 12.6465, so 12,000 / 12.6465.
    expect(monthlySavingFor(12000, 1, 12)).toBeCloseTo(948.88, 1);
  });

  it('asks for the whole amount with under a month left, and nothing with nothing short', () => {
    expect(monthlySavingFor(5000, 0.01, 12)).toBe(5000);
    expect(monthlySavingFor(0, 5, 12)).toBe(0);
  });
});

describe('goalStatus', () => {
  const base = {
    currentValue: 0,
    projectedValue: 0,
    inflationAdjustedTarget: 100,
    yearsToMaturity: 3,
  };

  it('is achieved once today’s value covers the inflated target, even past the date', () => {
    expect(goalStatus({ ...base, currentValue: 100, yearsToMaturity: 0 })).toBe('achieved');
  });

  it('is on track when the projection reaches the target', () => {
    expect(goalStatus({ ...base, projectedValue: 100 })).toBe('on-track');
  });

  it('is short when it does not, and past due once the date has gone', () => {
    expect(goalStatus({ ...base, projectedValue: 99 })).toBe('short');
    expect(goalStatus({ ...base, projectedValue: 99, yearsToMaturity: 0 })).toBe('past-due');
  });
});

describe('computeGoalProgress planning figures', () => {
  it('assumes the allocated assets’ own return for the monthly saving', () => {
    const progress = computeGoalProgress(goal({ targetAmount: 400000 }), converter());
    const ownReturn = asset().getIRR()!;
    expect(progress.assumedReturn).toBeCloseTo(ownReturn, 6);
    expect(progress.status).toBe('short');
    expect(progress.monthlyNeeded).toBeCloseTo(
      monthlySavingFor(progress.shortfall, progress.yearsToMaturity, ownReturn),
      6
    );
  });

  it('counts a market-priced asset under a year old at 0%, however well its first months went', () => {
    const doubledSince = (monthsAgo: number, valuedMonthsAgo = 0) =>
      new Asset({
        ...ASSET,
        valueModel: ValueModel.MARKET_BASED,
        maturityDate: undefined,
        maturityAmount: undefined,
        manualValue: 200000,
        manualValueUpdatedAt: addUtcMonths(utcToday(), -valuedMonthsAgo),
        investments: [
          new Investment({
            id: undefined,
            assetId: 1,
            type: InvestmentType.BUY,
            quantity: 1,
            totalAmount: 100000,
            date: addUtcMonths(utcToday(), -monthsAgo),
          }),
        ],
        sips: [],
      });
    const assumed = (monthsAgo: number, valuedMonthsAgo = 0) =>
      computeGoalProgress(
        goal({
          targetAmount: 900000,
          allocations: [{ asset: doubledSince(monthsAgo, valuedMonthsAgo), percentage: 100 }],
        }),
        converter()
      ).assumedReturn;

    expect(assumed(3)).toBe(0);
    expect(assumed(24)).toBeGreaterThan(0);
    // Bought 13 months ago but last valued 10 months in: still a plain return, not a yearly rate.
    expect(assumed(13, 3)).toBe(0);
  });
});

describe('a goal funded in another currency', () => {
  const year = new Date().getUTCFullYear();
  // INR per GBP: 100 ten years ago, 121 last year, 100 today. Drift: 1.21^(1/9) − 1.
  const rates = new CurrencyConverter(
    Currency.INR,
    new Map([[Currency.GBP, 100]]),
    Currency.INR,
    new Map([[Currency.GBP, { [String(year - 10)]: 100, [String(year - 1)]: 121 }]])
  );
  const drift = Math.pow(1.21, 1 / 9) - 1;
  const gbpAsset = asset({ currency: Currency.GBP });

  it('projects at today’s rate moved on by the drift', () => {
    const subject = goal({ allocations: [{ asset: gbpAsset, percentage: 100 }] });
    const progress = computeGoalProgress(subject, rates);
    const years = subject.getYearsToMaturity();

    expect(progress.currentValue).toBeCloseTo(gbpAsset.getValue()! * 100, 0);
    expect(progress.projectedValue / (200000 * 100)).toBeCloseTo(Math.pow(1 + drift, years), 4);
    expect(progress.drifts).toEqual([
      expect.objectContaining({ from: Currency.GBP, to: Currency.INR, lastYear: year - 1 }),
    ]);
  });

  it('assumes the asset’s return compounded with the drift', () => {
    const progress = computeGoalProgress(
      goal({ targetAmount: 10_000_000, allocations: [{ asset: gbpAsset, percentage: 100 }] }),
      rates
    );
    const irr = gbpAsset.getIRR()!;
    expect(progress.assumedReturn).toBeCloseTo(((1 + irr / 100) * (1 + drift) - 1) * 100, 6);
  });

  it('assumes no drift for an asset in the goal’s currency', () => {
    const progress = computeGoalProgress(goal(), rates);
    expect(progress.drifts).toEqual([]);
  });
});

describe('sharesByAsset', () => {
  it("lists each asset's other goals with their share and its value today, converted", () => {
    const usdFund = asset({ id: 7, currency: Currency.USD });
    const goals = [
      goal({ id: 1, name: 'Medical college', allocations: [{ asset: usdFund, percentage: 80 }] }),
      goal({
        id: 2,
        name: 'Engineering college',
        allocations: [{ asset: usdFund, percentage: 60 }],
      }),
      goal({ id: 3, name: 'School', allocations: [{ asset: usdFund, percentage: 10 }] }),
    ];

    const shares = sharesByAsset(goals, 1, converter({ USD: USD_RATE }), Currency.INR);

    expect(shares.get(7)).toEqual([
      { goalName: 'Engineering college', percentage: 60, value: expect.any(Number) },
      { goalName: 'School', percentage: 10, value: expect.any(Number) },
    ]);
    expect(shares.get(7)![0]!.value).toBeCloseTo(usdFund.getValue()! * 0.6 * USD_RATE, 0);
  });

  it('is empty for an asset no other goal uses', () => {
    const shares = sharesByAsset([goal({ id: 1 })], 1, converter(), Currency.INR);
    expect(shares.size).toBe(0);
  });
});
