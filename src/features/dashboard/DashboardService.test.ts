import { AssetClass } from '@/shared/AssetClass';
import { describe, expect, it } from 'vitest';
import { Asset, IAsset } from '@/features/wealth/Asset';
import { Investment, InvestmentType } from '@/features/wealth/Investment';
import { ValueModel } from '@/features/wealth/ValueModel';
import { IEMI } from '@/features/loan/EMI';
import { ILoan, Loan } from '@/features/loan/Loan';
import { Currency } from '@/shared/Currency';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { Frequency } from '@/shared/Frequency';
import { SIP } from '@/features/wealth/SIP';
import {
  computeAssetClassData,
  computeDashboard,
  computeUpcomingInstalments,
  computeDashboardMetrics,
  computeMonthlyInvestmentData,
  computePortfolioIRR,
  computeTimelineData,
} from './DashboardService';

const USD_RATE = 88;
const GBP_RATE = 112;

function converter(rates: Partial<Record<Currency, number>>): CurrencyConverter {
  return new CurrencyConverter(
    Currency.INR,
    new Map(Object.entries(rates) as [Currency, number][])
  );
}

const ASSET: IAsset = {
  id: 1,
  name: 'Test Asset',
  description: '',
  category: 'Stock',
  currency: Currency.INR,
  valueModel: ValueModel.MARKET_BASED,
  interestRate: undefined,
  maturityDate: undefined,
  maturityAmount: undefined,
  manualValue: 1500,
  manualValueUpdatedAt: new Date('2026-08-01'),
  script: undefined,
  scriptValue: undefined,
  scriptValueUpdatedAt: undefined,
};

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

function asset(overrides: Partial<IAsset> & { investedAmount?: number } = {}): Asset {
  const { investedAmount = 1000, ...assetOverrides } = overrides;
  return new Asset({
    ...ASSET,
    ...assetOverrides,
    investments: [
      new Investment({
        id: undefined,
        assetId: 1,
        type: InvestmentType.BUY,
        quantity: 10,
        totalAmount: investedAmount,
        date: daysAgo(90),
      }),
    ],
    sips: [],
  });
}

/**
 * A loan whose outstanding amount is stable over time: the schedule starts and
 * ends in the past, so the pending occurrences it projects never change.
 */
function loan(currency: Currency, emiAmount: number): Loan {
  const base: ILoan = {
    id: 1,
    name: 'Test Loan',
    description: '',
    principalAmount: 100000,
    currency,
    startDate: new Date('2020-01-01'),
  };
  const emi: IEMI = {
    id: 1,
    loanId: 1,
    name: 'EMI',
    amount: emiAmount,
    frequency: Frequency.MONTHLY,
    startDate: new Date('2020-01-01'),
    endDate: new Date('2020-04-01'),
    lastGeneratedDate: undefined,
  };
  return new Loan({ ...base, payments: [], emis: [emi] });
}

describe('computeDashboardMetrics', () => {
  it('reports every total in the base currency', () => {
    const inr = asset({ currency: Currency.INR });
    const usd = asset({ currency: Currency.USD });
    const rates = converter({ [Currency.USD]: USD_RATE });

    const metrics = computeDashboardMetrics([inr, usd], [], rates);

    expect(metrics.currency).toBe(Currency.INR);
    expect(metrics.totalAssetValue).toBeCloseTo(inr.getValue()! + usd.getValue()! * USD_RATE, 1);
    expect(metrics.totalInvestedAmount).toBeCloseTo(
      inr.getTotalInvestedAmount() + usd.getTotalInvestedAmount() * USD_RATE,
      1
    );
  });

  it('converts a loan before subtracting it from wealth', () => {
    const usdLoan = loan(Currency.USD, 500);
    const rates = converter({ [Currency.USD]: USD_RATE });

    const metrics = computeDashboardMetrics([], [usdLoan], rates);

    expect(metrics.totalLoanAmount).toBeCloseTo(usdLoan.getOutstandingAmount() * USD_RATE, 1);
    expect(metrics.totalWealth).toBeCloseTo(-metrics.totalLoanAmount, 1);
  });

  it('leaves profit percentage untouched by the conversion', () => {
    // Both sides of a holding convert at one rate, so the ratio is preserved:
    // the same portfolio in USD reports the same percentage as in INR.
    const inrOnly = computeDashboardMetrics(
      [asset({ currency: Currency.INR, investedAmount: 1000 })],
      [],
      converter({})
    );
    const usdOnly = computeDashboardMetrics(
      [asset({ currency: Currency.USD, investedAmount: 1000 })],
      [],
      converter({ [Currency.USD]: USD_RATE })
    );

    expect(usdOnly.profitLossPercentage).toBeCloseTo(inrOnly.profitLossPercentage, 6);
  });

  it('counts an unrated holding as zero and names the currency', () => {
    const inr = asset({ currency: Currency.INR });
    const gbp = asset({ currency: Currency.GBP });
    const rates = converter({ [Currency.USD]: USD_RATE });

    const metrics = computeDashboardMetrics([inr, gbp], [], rates);

    expect(metrics.totalAssetValue).toBeCloseTo(inr.getValue()!, 1);
    expect(metrics.unratedCurrencies).toEqual([Currency.GBP]);
  });

  it('names an unrated loan currency too, since a zeroed loan inflates wealth', () => {
    const metrics = computeDashboardMetrics([], [loan(Currency.GBP, 500)], converter({}));

    expect(metrics.totalLoanAmount).toBe(0);
    expect(metrics.totalWealth).toBe(0);
    expect(metrics.unratedCurrencies).toEqual([Currency.GBP]);
  });

  it('reports no unrated currencies when every holding can be converted', () => {
    const metrics = computeDashboardMetrics(
      [asset({ currency: Currency.USD }), asset({ currency: Currency.GBP })],
      [loan(Currency.INR, 500)],
      converter({ [Currency.USD]: USD_RATE, [Currency.GBP]: GBP_RATE })
    );

    expect(metrics.unratedCurrencies).toEqual([]);
  });
});

describe('computeAssetClassData', () => {
  it('weighs classes by their converted value', () => {
    const rates = converter({ [Currency.USD]: USD_RATE });
    const inr = asset({ currency: Currency.INR, assetClass: AssetClass.EQUITY });
    const usd = asset({ currency: Currency.USD, assetClass: AssetClass.DEBT });

    const [first, second] = computeAssetClassData([inr, usd], rates);

    // The USD holding is the same size in its own currency but ~88x once
    // converted, so it must lead the allocation.
    expect(first.label).toBe('Debt');
    expect(second.label).toBe('Equity');
    expect(first.percentage + second.percentage).toBeCloseTo(100, 6);
  });

  it('drops a class whose only asset has no rate', () => {
    const categories = computeAssetClassData(
      [asset({ currency: Currency.GBP, category: 'Fund' })],
      converter({})
    );

    expect(categories).toEqual([]);
  });
});

describe('received (gifted or inherited) holdings', () => {
  const inherited = () =>
    new Asset({
      ...ASSET,
      manualValue: 900,
      manualValueUpdatedAt: new Date(),
      investments: [
        new Investment({
          id: undefined,
          assetId: 1,
          type: InvestmentType.RECEIVED,
          quantity: undefined,
          totalAmount: 600,
          date: daysAgo(400),
        }),
        new Investment({
          id: undefined,
          assetId: 1,
          type: InvestmentType.BUY,
          quantity: undefined,
          totalAmount: 100,
          date: daysAgo(20),
        }),
      ],
      sips: [],
    });

  it('keeps it out of invested, measures the gain from both, and nets it out of what was built', () => {
    const metrics = computeDashboardMetrics([inherited()], [], converter({}));
    const value = metrics.totalAssetValue;

    expect(metrics.totalInvestedAmount).toBe(100);
    expect(metrics.totalReceivedAmount).toBe(600);
    expect(metrics.totalProfitLoss).toBeCloseTo(value - 700, 6);
    expect(metrics.selfBuiltWealth).toBeCloseTo(value - 600, 6);
  });

  it('is not a month of investing', () => {
    const months = computeMonthlyInvestmentData([inherited()], converter({}));
    expect(months.reduce((sum, month) => sum + month.amount, 0)).toBe(100);
  });
});

describe('computeMonthlyInvestmentData', () => {
  it('converts each investment through its own asset currency', () => {
    const date = daysAgo(20);
    const inr = new Asset({
      ...ASSET,
      currency: Currency.INR,
      investments: [
        new Investment({
          id: undefined,
          assetId: 1,
          type: InvestmentType.BUY,
          quantity: 1,
          totalAmount: 1000,
          date,
        }),
      ],
      sips: [],
    });
    const usd = new Asset({
      ...ASSET,
      currency: Currency.USD,
      investments: [
        new Investment({
          id: undefined,
          assetId: 2,
          type: InvestmentType.BUY,
          quantity: 1,
          totalAmount: 100,
          date,
        }),
      ],
      sips: [],
    });

    const monthly = computeMonthlyInvestmentData(
      [inr, usd],
      converter({ [Currency.USD]: USD_RATE }),
      date
    );

    expect(monthly).toHaveLength(1);
    expect(monthly[0].amount).toBeCloseTo(1000 + 100 * USD_RATE, 1);
  });

  it('nets a sell against the month it happened in', () => {
    const trade = (type: InvestmentType, totalAmount: number, date: string) =>
      new Investment({
        id: undefined,
        assetId: 1,
        type,
        quantity: 1,
        totalAmount,
        date: new Date(date),
      });
    const fund = new Asset({
      ...ASSET,
      investments: [
        trade(InvestmentType.BUY, 1000, '2025-03-05'),
        trade(InvestmentType.SELL, 400, '2025-03-20'),
      ],
      sips: [],
    });

    const monthly = computeMonthlyInvestmentData([fund], converter({}), new Date('2025-03-31'));

    expect(monthly).toHaveLength(1);
    expect(monthly[0].amount).toBe(600);
    expect(monthly[0].month).toBe('Mar 2025');
  });

  it('fills every month up to today with zero and lets a net sell go negative', () => {
    const trade = (type: InvestmentType, totalAmount: number, date: string) =>
      new Investment({
        id: undefined,
        assetId: 1,
        type,
        quantity: 1,
        totalAmount,
        date: new Date(date),
      });
    const fund = new Asset({
      ...ASSET,
      investments: [
        trade(InvestmentType.BUY, 1000, '2025-01-10'),
        trade(InvestmentType.SELL, 300, '2025-03-15'),
      ],
      sips: [],
    });

    const monthly = computeMonthlyInvestmentData([fund], converter({}), new Date('2025-04-02'));

    expect(monthly.map(item => [item.month, item.amount])).toEqual([
      ['Jan 2025', 1000],
      ['Feb 2025', 0],
      ['Mar 2025', -300],
      ['Apr 2025', 0],
    ]);
  });
});

describe('computeTimelineData', () => {
  const TODAY = new Date(Date.UTC(2026, 5, 15));
  /** A market-based fund built from `count` monthly buys of `amount`, worth `value` today. */
  function monthlyBuys(
    count: number,
    amount: number,
    value: number,
    currency: Currency = Currency.INR
  ): Asset {
    const investments = Array.from(
      { length: count },
      (_, i) =>
        new Investment({
          id: i,
          assetId: 1,
          type: InvestmentType.BUY,
          quantity: 100,
          totalAmount: amount,
          date: new Date(Date.UTC(2020, i, 1)),
        })
    );
    return new Asset({
      ...ASSET,
      currency,
      manualValue: value,
      manualValueUpdatedAt: new Date(Date.UTC(2026, 0, 1)),
      investments,
      sips: [],
    });
  }

  it('plots the value the asset actually had on each date', () => {
    // The regression this pins: the value was scaled by the share of quantity
    // held by that date, on top of `getValueOn` already being historical. That
    // second discount pushed every early point toward zero and drew invested
    // above value for years, on a fund that only ever gained.
    const fund = monthlyBuys(60, 10000, 900000);

    const timeline = computeTimelineData([fund], converter({}), TODAY);

    timeline.forEach(point => {
      expect(point.assetValue).toBeCloseTo(fund.getValueOn(point.date)!, 6);
      expect(point.assetValue).toBeGreaterThanOrEqual(point.cumulativeInvested);
    });
  });

  it('converts each asset from its own currency', () => {
    const inr = monthlyBuys(12, 10000, 200000);
    const usd = monthlyBuys(12, 100, 2000, Currency.USD);

    const [first] = computeTimelineData([inr, usd], converter({ [Currency.USD]: USD_RATE }), TODAY);

    expect(first.cumulativeInvested).toBeCloseTo(10000 + 100 * USD_RATE, 1);
    expect(first.assetValue).toBeCloseTo(
      inr.getValueOn(first.date)! + usd.getValueOn(first.date)! * USD_RATE,
      1
    );
  });

  it('reduces cumulative invested by the cost of the units sold', () => {
    // `totalAmount` is stored positive with the direction in `type`, so summing
    // the raw totals made a sell look like more money going in.
    const holding = new Asset({
      ...ASSET,
      manualValue: 60000,
      manualValueUpdatedAt: new Date(Date.UTC(2026, 0, 1)),
      investments: [
        new Investment({
          id: 1,
          assetId: 1,
          type: InvestmentType.BUY,
          quantity: 100,
          totalAmount: 100000,
          date: new Date(Date.UTC(2020, 0, 1)),
        }),
        new Investment({
          id: 2,
          assetId: 1,
          type: InvestmentType.SELL,
          quantity: 40,
          totalAmount: 50000,
          date: new Date(Date.UTC(2023, 0, 1)),
        }),
      ],
      sips: [],
    });

    const timeline = computeTimelineData([holding], converter({}), TODAY);
    const bought = timeline[0];
    const sold = timeline.find(point => point.date.getUTCFullYear() === 2023)!;

    expect(bought.cumulativeInvested).toBe(100000);
    // 40 of 100 units sold: the cost of the 60 still held, not 1,00,000 − 50,000.
    expect(sold.cumulativeInvested).toBeCloseTo(60000, 6);
    // The same figure the rest of the app reports for that date.
    expect(sold.cumulativeInvested).toBe(holding.getTotalInvestedAmount(sold.date));
  });

  it('plots one point per month, on its last day, ending today', () => {
    // Three buys, then a quiet stretch: the quiet months still get a point
    // because the value grows through them.
    const fund = monthlyBuys(3, 10000, 40000);

    const timeline = computeTimelineData([fund], converter({}), new Date(Date.UTC(2020, 4, 10)));

    expect(timeline.map(point => point.date.toISOString())).toEqual([
      '2020-01-31T00:00:00.000Z',
      '2020-02-29T00:00:00.000Z',
      '2020-03-31T00:00:00.000Z',
      '2020-04-30T00:00:00.000Z',
      '2020-05-10T00:00:00.000Z',
    ]);
    expect(timeline.map(point => point.cumulativeInvested)).toEqual([
      10000, 20000, 30000, 30000, 30000,
    ]);
  });

  it('is empty with no transactions', () => {
    expect(computeTimelineData([], converter({}), TODAY)).toEqual([]);
  });
});

describe('computeUpcomingInstalments', () => {
  const today = new Date('2026-06-01');
  const till = new Date('2026-07-01');

  function withSip(startDate: Date): Asset {
    const base = asset();
    return new Asset({
      ...base,
      investments: [],
      sips: [
        new SIP({
          id: 1,
          assetId: 1,
          price: 500,
          frequency: Frequency.MONTHLY,
          startDate,
          endDate: undefined,
          lastGeneratedDate: undefined,
        }),
      ],
    });
  }

  it('lists SIPs and EMIs due in the window, soonest first, in their own currency', () => {
    const loanDue = new Loan({
      id: 2,
      name: 'Car',
      description: '',
      principalAmount: 10000,
      currency: Currency.USD,
      startDate: new Date('2026-05-01'),
      payments: [],
      emis: [
        {
          id: 3,
          loanId: 2,
          name: 'EMI',
          amount: 300,
          frequency: Frequency.MONTHLY,
          startDate: new Date('2026-06-05'),
          endDate: undefined,
          lastGeneratedDate: undefined,
        },
      ],
    });

    const upcoming = computeUpcomingInstalments(
      [withSip(new Date('2026-06-10'))],
      [loanDue],
      today,
      till
    );

    expect(upcoming.map(item => [item.kind, item.date.toISOString().slice(0, 10)])).toEqual([
      ['emi', '2026-06-05'],
      ['sip', '2026-06-10'],
    ]);
    expect(upcoming[0]).toMatchObject({ towards: 'Car', amount: 300, currency: Currency.USD });
  });

  it('leaves out instalments dated before the window', () => {
    expect(
      computeUpcomingInstalments([withSip(new Date('2026-05-20'))], [], today, till).map(item =>
        item.date.toISOString().slice(0, 10)
      )
    ).toEqual(['2026-06-20']);
  });
});

describe('computeDashboard', () => {
  const input = {
    assets: [asset()],
    loans: [loan(Currency.INR, 1000)],
    goals: [],
    monthlyExpenses: [],
    targets: [],
  };

  it('has no drift until a target allocation is set', () => {
    expect(computeDashboard(input, converter({})).drift).toBeUndefined();
    const drift = computeDashboard(
      { ...input, targets: [{ category: 'Equity', targetPercent: 100 }] },
      converter({})
    ).drift;
    expect(drift?.rows[0]).toMatchObject({ category: 'Equity', actualPercent: 100 });
  });

  it('leaves holdings kept out of allocation off the allocation chart, and says what they are worth', () => {
    const land = asset({ assetClass: AssetClass.REAL_ESTATE, excludeFromAllocation: true });
    const dashboard = computeDashboard({ ...input, assets: [asset(), land] }, converter({}));

    expect(dashboard.categories.map(entry => entry.label)).toEqual(['Equity']);
    expect(dashboard.excludedFromAllocation).toBe(land.getValue());
  });

  it('names loans with instalments past due', () => {
    // The fixture loan's four 2020 instalments were never paid.
    expect(computeDashboard(input, converter({})).overdueLoans).toEqual([
      { id: 1, name: 'Test Loan', count: 4 },
    ]);
  });
});

describe('computePortfolioIRR', () => {
  const today = new Date('2026-06-01');
  const grewTenPercentForTwoYears = (currency: Currency) =>
    new Asset({
      ...ASSET,
      currency,
      manualValue: 1210,
      manualValueUpdatedAt: today,
      investments: [
        new Investment({
          id: undefined,
          assetId: 1,
          type: InvestmentType.BUY,
          quantity: 1,
          totalAmount: 1000,
          date: new Date('2024-06-01'),
        }),
      ],
      sips: [],
    });

  it('solves one rate across assets in different currencies', () => {
    const assets = [
      grewTenPercentForTwoYears(Currency.INR),
      grewTenPercentForTwoYears(Currency.USD),
    ];
    expect(computePortfolioIRR(assets, converter({ [Currency.USD]: USD_RATE }), today)).toBeCloseTo(
      10,
      0
    );
  });

  it('is 0 with nothing recorded', () => {
    expect(computePortfolioIRR([], converter({}), today)).toBe(0);
  });
});

describe('dashboard figures at each year rate', () => {
  // INR per GBP: 100 in 2020, 110 in 2023, 112 today.
  const yearly = new CurrencyConverter(
    Currency.INR,
    new Map([[Currency.GBP, GBP_RATE]]),
    Currency.INR,
    new Map([[Currency.GBP, { '2020': 100, '2023': 110 }]])
  );
  const on = (iso: string) => new Date(`${iso}T00:00:00Z`);
  const gbp = new Asset({
    ...ASSET,
    currency: Currency.GBP,
    manualValue: 900,
    manualValueUpdatedAt: new Date(),
    investments: [
      new Investment({
        id: undefined,
        assetId: 1,
        type: InvestmentType.BUY,
        quantity: 0,
        totalAmount: 1000,
        date: on('2020-06-15'),
      }),
      new Investment({
        id: undefined,
        assetId: 1,
        type: InvestmentType.BUY,
        quantity: 0,
        totalAmount: 100,
        date: on('2023-06-15'),
      }),
    ],
    sips: [],
  });

  it('puts each month at its own year rate', () => {
    const months = computeMonthlyInvestmentData([gbp], yearly, on('2023-06-30'));
    expect(months[0].amount).toBe(100_000);
    expect(months[months.length - 1].amount).toBe(11_000);
  });

  it('totals invested at the rate of each payment and value at today', () => {
    const metrics = computeDashboardMetrics([gbp], [], yearly);
    expect(metrics.totalInvestedAmount).toBe(111_000);
    expect(metrics.totalAssetValue).toBe(900 * GBP_RATE);
  });

  it('draws the timeline cost line at the year rates', () => {
    const points = computeTimelineData([gbp], yearly, on('2023-06-30'));
    expect(points[0].cumulativeInvested).toBe(100_000);
    expect(points[points.length - 1].cumulativeInvested).toBe(111_000);
  });
});
