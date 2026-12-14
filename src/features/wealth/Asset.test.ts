import { describe, expect, it, vi } from 'vitest';
import { IRRCalculator } from '@/shared/IRRCalculator';
import { Currency } from '@/shared/Currency';
import { Asset, IAsset, needsScriptExecution } from './Asset';
import { Investment, InvestmentType, summariseTransactions } from './Investment';
import { ValueModel } from './ValueModel';
import { AssetClass } from '@/shared/AssetClass';
import { CurrencyConverter } from '@/shared/CurrencyConverter';

const BASE: IAsset = {
  id: 1,
  name: 'Test Asset',
  description: '',
  category: 'Stock',
  currency: Currency.INR,
  valueModel: ValueModel.MARKET_BASED,
  interestRate: undefined,
  maturityDate: undefined,
  maturityAmount: undefined,
  manualValue: undefined,
  manualValueUpdatedAt: undefined,
  script: undefined,
  scriptValue: undefined,
  scriptValueUpdatedAt: undefined,
};

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

function tx(
  type: InvestmentType,
  quantity: number,
  totalAmount: number,
  date: Date = daysAgo(30)
): Investment {
  return new Investment({ id: undefined, assetId: 1, type, quantity, totalAmount, date });
}

function assetWith(investments: Investment[]): Asset {
  return new Asset({ ...BASE, investments, sips: [] });
}

describe('Asset buy/sell aggregation', () => {
  it('adds buys and subtracts sells from the total quantity', () => {
    const asset = assetWith([
      tx(InvestmentType.BUY, 10, 1000, daysAgo(60)),
      tx(InvestmentType.SELL, 4, 500, daysAgo(30)),
    ]);

    expect(asset.getTotalQty()).toBe(6);
  });

  it('reflects sells in current holdings', () => {
    const asset = assetWith([
      tx(InvestmentType.BUY, 100, 10_000, daysAgo(60)),
      tx(InvestmentType.SELL, 40, 5_000, daysAgo(10)),
    ]);

    expect(asset.getCurrentHoldings()).toBe(60);
  });

  it('reports zero holdings once everything is sold, not "no units recorded"', () => {
    const asset = assetWith([
      tx(InvestmentType.BUY, 10, 1000, daysAgo(60)),
      tx(InvestmentType.SELL, 10, 1200, daysAgo(5)),
    ]);

    // `undefined` here means "this asset does not count units", which
    // `getMarketValue` reads as a licence to take the script value whole. A
    // position that has been sold in full is the opposite of that.
    expect(asset.getCurrentHoldings()).toBe(0);
  });

  it('keeps a fractional holding rather than rounding it away', () => {
    const asset = assetWith([tx(InvestmentType.BUY, 0.6, 1000, daysAgo(60))]);

    expect(asset.getCurrentHoldings()).toBe(0.6);
  });

  it('records no units for an asset whose transactions carry only amounts', () => {
    const asset = assetWith([tx(InvestmentType.BUY, 0, 1000, daysAgo(60))]);

    expect(asset.getCurrentHoldings()).toBeUndefined();
  });

  it('excludes transactions after the "till" date', () => {
    const asset = assetWith([
      tx(InvestmentType.BUY, 10, 1000, daysAgo(60)),
      tx(InvestmentType.SELL, 4, 500, daysAgo(5)),
    ]);

    expect(asset.getTotalInvestedAmount(daysAgo(30))).toBe(1000);
    expect(asset.getTotalQty(daysAgo(30))).toBe(10);
  });

  it('treats a fully bought-and-sold position as zero net investment', () => {
    const asset = assetWith([
      tx(InvestmentType.BUY, 10, 1000, daysAgo(60)),
      tx(InvestmentType.SELL, 10, 1000, daysAgo(5)),
    ]);

    expect(asset.getTotalInvestedAmount()).toBe(0);
    expect(asset.getTotalQty()).toBe(0);
  });
});

describe('Investment', () => {
  it('stores amounts positive and applies direction via type', () => {
    const buy = tx(InvestmentType.BUY, 10, 1000);
    const sell = tx(InvestmentType.SELL, 10, 1000);

    expect(buy.totalAmount).toBe(1000);
    expect(sell.totalAmount).toBe(1000);
    expect(buy.getSignedAmount()).toBe(1000);
    expect(sell.getSignedAmount()).toBe(-1000);
    expect(buy.getSignedQuantity()).toBe(10);
    expect(sell.getSignedQuantity()).toBe(-10);
  });

  it('derives unit price from the total', () => {
    expect(tx(InvestmentType.BUY, 4, 1000).getUnitPrice()).toBe(250);
  });

  it('falls back to the total when there is no quantity', () => {
    const noQty = new Investment({
      id: undefined,
      assetId: 1,
      type: InvestmentType.BUY,
      quantity: undefined,
      totalAmount: 750,
      date: daysAgo(1),
    });

    expect(noQty.getUnitPrice()).toBe(750);
    expect(noQty.getSignedQuantity()).toBe(0);
  });
});

/**
 * Both cases here produced an asset whose money counted as invested while its
 * value accounted for none of it — which is what drew the dashboard timeline's
 * invested line above its value line for years.
 */
describe('Asset valuation when money arrives after the model stops watching', () => {
  const utc = (y: number, m: number) => new Date(Date.UTC(y, m, 1));

  /** Deposits carry no quantity, as fixed-deposit-style records generally do. */
  function deposits(...at: [number, number, number][]): Investment[] {
    return at.map(
      ([y, m, amount], i) =>
        new Investment({
          id: i,
          assetId: 1,
          type: InvestmentType.BUY,
          quantity: undefined,
          totalAmount: amount,
          date: utc(y, m),
        })
    );
  }

  it('still holds money deposited after a fixed-income asset matured', () => {
    // Maturity stops the interest, not the money. Growth was capped at the
    // maturity date *and* the later deposit was dropped from the sum entirely,
    // so 100,000 put in after maturity valued at nothing for ever.
    const fd = new Asset({
      ...BASE,
      valueModel: ValueModel.FIXED_INCOME,
      interestRate: 7,
      maturityDate: utc(2020, 5),
      investments: deposits([2019, 0, 100000], [2020, 8, 100000]),
      sips: [],
    });

    const beforeTheLateDeposit = fd.getValueOn(utc(2020, 7))!;

    // The late deposit adds its face value: it earns nothing further, and what
    // it might earn elsewhere is not something this asset records.
    expect(fd.getValueOn(utc(2021, 0))).toBeCloseTo(beforeTheLateDeposit + 100000, 6);
    expect(fd.getValueOn(utc(2021, 0))).toBeGreaterThan(fd.getTotalInvestedAmount(utc(2021, 0)));
  });

  it('fits the market IRR only against the money the recorded value measured', () => {
    // A value noted in mid-2020 cannot account for deposits made in 2022 and
    // 2024. Fitting them against it asked for the rate at which 200,000 grows
    // into 250,000 *and* 500,000 into 250,000; the solver answered -100%, which
    // valued the whole asset at zero on every date.
    const staleValue = new Asset({
      ...BASE,
      manualValue: 250000,
      manualValueUpdatedAt: utc(2020, 5),
      investments: deposits([2019, 0, 100000], [2020, 0, 100000], [2022, 0, 100000]),
      sips: [],
    });

    expect(staleValue.getIRR()).toBeGreaterThan(0);
    expect(staleValue.getValue()).toBeGreaterThan(0);
    // The fit is self-consistent: valued on its own valuation date, the asset is
    // worth what was recorded there, to the solver's 0.01% convergence tolerance.
    expect(staleValue.getValueOn(utc(2020, 5))! / 250000).toBeCloseTo(1, 3);
  });

  it('leaves an asset whose value is current exactly as it was', () => {
    // The guard on the fix above: it must change nothing for the ordinary case
    // where every deposit predates the recorded value.
    const current = new Asset({
      ...BASE,
      manualValue: 600000,
      manualValueUpdatedAt: utc(2026, 8),
      investments: deposits([2019, 0, 100000], [2020, 0, 100000], [2022, 0, 100000]),
      sips: [],
    });

    expect(current.getIRR()).toBeCloseTo(11.4, 1);
    // 235,570 under the old solver's 0.01% tolerance; the exact rate gives 235,576.
    expect(current.getValueOn(utc(2021, 0))).toBeCloseTo(235576, 0);
  });
});

describe('needsScriptExecution', () => {
  const SCRIPTED: IAsset = { ...BASE, script: 'exports.getValue = async () => 1;' };

  it('is answerable from a stored row, without its transactions', () => {
    // The startup refresh asks this of every asset. Building the entities to ask
    // it costs two extra queries each — for data the question never reads.
    expect(needsScriptExecution(SCRIPTED)).toBe(true);
  });

  it('agrees with the method on the entity', () => {
    const asset = new Asset({ ...SCRIPTED, investments: [], sips: [] });

    expect(asset.needsScriptExecution()).toBe(needsScriptExecution(SCRIPTED));
  });

  it('is false without a script, whatever the value model', () => {
    expect(needsScriptExecution(BASE)).toBe(false);
  });

  it('is false for a value model no script feeds', () => {
    expect(needsScriptExecution({ ...SCRIPTED, valueModel: ValueModel.FIXED_INCOME })).toBe(false);
  });

  it('waits a day between runs, and no longer', () => {
    const hourOld = { ...SCRIPTED, scriptValue: 12, scriptValueUpdatedAt: daysAgo(0.5) };
    const twoDaysOld = { ...SCRIPTED, scriptValue: 12, scriptValueUpdatedAt: daysAgo(2) };

    expect(needsScriptExecution(hourOld)).toBe(false);
    expect(needsScriptExecution(twoDaysOld)).toBe(true);
  });

  it('runs when a value was stamped but never recorded', () => {
    expect(needsScriptExecution({ ...SCRIPTED, scriptValueUpdatedAt: daysAgo(0) })).toBe(true);
  });
});

describe('a market-based asset valued by script', () => {
  const NAV = 250;
  const SCRIPTED: IAsset = {
    ...BASE,
    script: 'exports.getValue = async () => 250;',
    scriptValue: NAV,
    scriptValueUpdatedAt: daysAgo(0),
  };

  it('multiplies a fractional holding by the unit price', () => {
    const asset = new Asset({
      ...SCRIPTED,
      investments: [tx(InvestmentType.BUY, 0.6, 120, daysAgo(30))],
      sips: [],
    });

    expect(asset.getMarketValue()).toBeCloseTo(NAV * 0.6, 6);
  });

  it('takes the script value whole when the asset records no units', () => {
    const asset = new Asset({
      ...SCRIPTED,
      investments: [tx(InvestmentType.BUY, 0, 200, daysAgo(30))],
      sips: [],
    });

    expect(asset.getMarketValue()).toBe(NAV);
  });

  it('is worth its recorded value with no transactions to fit a rate to', () => {
    // The solver has nothing to discount and answered 0, so an asset carrying a
    // perfectly good price read as worthless and pulled the portfolio down.
    const asset = new Asset({ ...SCRIPTED, investments: [], sips: [] });

    expect(asset.getValue()).toBe(NAV);
  });

  it('has no value when neither a script nor a manual figure has produced one', () => {
    const asset = new Asset({ ...BASE, investments: [], sips: [] });

    expect(asset.getValue()).toBeUndefined();
  });

  it('is worth nothing on a date before its first recorded purchase', () => {
    // Distinct from the no-transactions-ever case above: this asset does
    // record transactions, just none yet as of the queried date. Pricing it
    // at today's holdings and today's script value here is what turned a
    // brand-new holding's first purchase into a cliff in the investment
    // timeline chart — every earlier date showed it already fully bought.
    const asset = new Asset({
      ...SCRIPTED,
      investments: [tx(InvestmentType.BUY, 10, 1000, daysAgo(5))],
      sips: [],
    });

    expect(asset.getValueOn(daysAgo(10))).toBe(0);
  });
});

describe('Asset detail figures', () => {
  const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

  it('lists transactions newest first without reordering the entity', () => {
    const older = tx(InvestmentType.BUY, 1, 100, day('2024-01-01'));
    const newer = tx(InvestmentType.SELL, 1, 120, day('2024-06-01'));
    const asset = assetWith([older, newer]);
    expect(asset.getTransactions()).toEqual([newer, older]);
    expect(asset.getInvestments(day('2025-01-01'), false)).toEqual([older, newer]);
  });

  it('measures maturity progress from the first investment', () => {
    const asset = new Asset({
      ...BASE,
      valueModel: ValueModel.FIXED_INCOME,
      interestRate: 7,
      maturityDate: day('2025-01-01'),
      investments: [tx(InvestmentType.BUY, 0, 1000, day('2023-01-01'))],
      sips: [],
    });
    expect(asset.getMaturityProgress(day('2024-01-01'))).toBeCloseTo(50, 0);
    expect(asset.getMaturityProgress(day('2026-01-01'))).toBe(100);
  });

  it('has no maturity progress before anything is invested', () => {
    const asset = new Asset({
      ...BASE,
      maturityDate: day('2025-01-01'),
      investments: [],
      sips: [],
    });
    expect(asset.getMaturityProgress(day('2024-01-01'))).toBeUndefined();
  });

  it('gives no return percent with nothing invested', () => {
    expect(assetWith([]).getReturnPercent()).toBeUndefined();
  });

  it('summarises buys and sells gross', () => {
    expect(
      summariseTransactions([
        tx(InvestmentType.BUY, 1, 100),
        tx(InvestmentType.BUY, 1, 50),
        tx(InvestmentType.SELL, 1, 70),
        tx(InvestmentType.RECEIVED, 1, 40),
      ])
    ).toEqual({
      buys: 2,
      sells: 1,
      receipts: 1,
      bought: 150,
      sold: 70,
      received: 40,
      dividends: 0,
      dividendTotal: 0,
    });
  });
});

describe('Asset received (gifted or inherited)', () => {
  // 100 g of inherited gold worth 6,00,000 then, 10 g bought later; worth 8,00,000 now.
  const gold = () =>
    new Asset({
      ...BASE,
      manualValue: 800_000,
      manualValueUpdatedAt: new Date(),
      investments: [
        tx(InvestmentType.RECEIVED, 100, 600_000, daysAgo(800)),
        tx(InvestmentType.BUY, 10, 65_000, daysAgo(200)),
      ],
      sips: [],
    });

  it('keeps received out of invested and reports it apart', () => {
    expect(gold().getTotalInvestedAmount()).toBe(65_000);
    expect(gold().getTotalReceivedAmount()).toBe(600_000);
  });

  it('measures the gain from invested plus received, not from invested alone', () => {
    const asset = gold();
    const gain = asset.getValue()! - 665_000;
    expect(asset.getProfitLoss()).toBeCloseTo(gain, 6);
    expect(asset.getReturnPercent()).toBeCloseTo((gain / 665_000) * 100, 6);
  });

  it('counts the received units as held', () => {
    expect(gold().getCurrentHoldings()).toBe(110);
  });

  it('is worth nothing before it was received, and grows at a sane IRR', () => {
    expect(gold().getValueOn(daysAgo(900))).toBe(0);
    const irr = gold().getIRR()!;
    expect(irr).toBeGreaterThan(5);
    expect(irr).toBeLessThan(20);
  });
});

describe('Asset IRR', () => {
  it('is solved once per entity, however many dates are valued', () => {
    const asset = new Asset({
      ...BASE,
      manualValue: 1200,
      manualValueUpdatedAt: daysAgo(1),
      investments: [tx(InvestmentType.BUY, 10, 1000, daysAgo(400))],
      sips: [],
    });
    const solve = vi.spyOn(IRRCalculator.getInstance(), 'calculateIRR');

    const first = asset.getIRR();
    for (const days of [300, 200, 100]) asset.getValueOn(daysAgo(days));

    expect(asset.getIRR()).toBe(first);
    expect(solve).toHaveBeenCalledTimes(1);
    solve.mockRestore();
  });
});

describe('an asset written down to nothing', () => {
  it('reports the whole amount invested as the loss', () => {
    const asset = new Asset({
      ...BASE,
      manualValue: 0,
      manualValueUpdatedAt: new Date(),
      investments: [tx(InvestmentType.BUY, 0, 1000)],
      sips: [],
    });

    expect(asset.getValue()).toBe(0);
    expect(asset.getProfitLoss()).toBe(-1000);
  });
});

describe('an asset with no price yet', () => {
  it('is valued at what went in, not at nothing', () => {
    const asset = assetWith([tx(InvestmentType.BUY, 0, 1000)]);

    expect(asset.getValue()).toBe(1000);
    expect(asset.getProfitLoss()).toBe(0);
  });
});

describe('a position sold in full', () => {
  it('is not a total loss, and was worth something while it was held', () => {
    const asset = new Asset({
      ...BASE,
      scriptValue: 150,
      scriptValueUpdatedAt: new Date(),
      investments: [
        tx(InvestmentType.BUY, 10, 1000, daysAgo(400)),
        tx(InvestmentType.SELL, 10, 1500, daysAgo(30)),
      ],
      sips: [],
    });

    expect(asset.getValue()).toBe(0);
    expect(asset.getIRR()).not.toBe(-100);
    expect(asset.getValueOn(daysAgo(200))).toBeGreaterThan(0);
  });

  it('counts fractional units that sum to a rounding error as sold', () => {
    const asset = new Asset({
      ...BASE,
      scriptValue: 150,
      scriptValueUpdatedAt: new Date(),
      investments: [
        tx(InvestmentType.BUY, 0.1, 100, daysAgo(400)),
        tx(InvestmentType.BUY, 0.1, 100, daysAgo(300)),
        tx(InvestmentType.BUY, 0.1, 100, daysAgo(200)),
        tx(InvestmentType.SELL, 0.3, 450, daysAgo(30)),
      ],
      sips: [],
    });

    expect(asset.getCurrentHoldings()).toBe(0);
    expect(asset.getValue()).toBe(0);
  });
});

describe('a maturity-based policy valued on an earlier date', () => {
  const premium = (year: number) =>
    tx(InvestmentType.BUY, 0, 50000, new Date(Date.UTC(year, 5, 1)));
  const policy = new Asset({
    ...BASE,
    valueModel: ValueModel.MATURITY_BASED,
    maturityDate: new Date(Date.UTC(2041, 5, 1)),
    maturityAmount: 1500000,
    manualValue: undefined,
    manualValueUpdatedAt: undefined,
    investments: [2021, 2022, 2023, 2024].map(premium),
    sips: [],
  });

  it('is worth at least what was paid in, not zero, after the first premiums', () => {
    // Fitting the rate to only the first one or two premiums against the whole
    // maturity amount used to solve to nothing, and the value read as 0.
    for (const year of [2021, 2022, 2023]) {
      const on = new Date(Date.UTC(year, 5, 2));
      expect(policy.getValueOn(on)).toBeGreaterThanOrEqual(policy.getTotalInvestedAmount(on));
    }
  });
});

describe('a maturity-based policy with a recorded surrender value', () => {
  const policy = (manualValue?: number, valuedOn?: Date) =>
    new Asset({
      ...BASE,
      valueModel: ValueModel.MATURITY_BASED,
      maturityDate: daysAgo(-3650),
      maturityAmount: 1500000,
      manualValue,
      manualValueUpdatedAt: valuedOn,
      investments: [
        tx(InvestmentType.BUY, 0, 50000, daysAgo(700)),
        tx(InvestmentType.BUY, 0, 50000, daysAgo(335)),
        tx(InvestmentType.BUY, 0, 50000, daysAgo(10)),
      ],
      sips: [],
    });

  it('is worth the recorded value, plus premiums paid since, not the maturity curve', () => {
    expect(policy(120000, daysAgo(30)).getValue()).toBeCloseTo(170000, 6);
  });

  it('follows the maturity curve before the value was recorded', () => {
    const on = daysAgo(60);
    expect(policy(120000, daysAgo(30)).getValueOn(on)).toBeCloseTo(policy().getValueOn(on)!, 6);
  });
});

/**
 * Today's worth is what was recorded, plus money added since — never a figure
 * re-derived through the IRR. Growing a value through the IRR moved every
 * August valuation forward by months of assumed growth, and when the solver hit
 * its old ±100% cap a price read in pence instead of pounds showed as a
 * believable +100% rather than an obviously wrong number.
 */
describe('a market-based asset valued on or after its valuation date', () => {
  it('is worth exactly the recorded value, not that value grown to today', () => {
    const asset = new Asset({
      ...BASE,
      manualValue: 1500,
      manualValueUpdatedAt: daysAgo(100),
      investments: [tx(InvestmentType.BUY, 0, 1000, daysAgo(800))],
      sips: [],
    });

    expect(asset.getValue()).toBe(1500);
  });

  it('adds money put in after the valuation at face value', () => {
    const asset = new Asset({
      ...BASE,
      manualValue: 1500,
      manualValueUpdatedAt: daysAgo(100),
      investments: [
        tx(InvestmentType.BUY, 0, 1000, daysAgo(800)),
        tx(InvestmentType.BUY, 0, 200, daysAgo(50)),
      ],
      sips: [],
    });

    expect(asset.getValue()).toBe(1700);
    // A date between the valuation and the later deposit has only the value.
    expect(asset.getValueOn(daysAgo(60))).toBe(1500);
  });

  it('prices every unit held at the per-unit script value, including units bought since', () => {
    const asset = new Asset({
      ...BASE,
      scriptValue: 250,
      scriptValueUpdatedAt: daysAgo(10),
      investments: [
        tx(InvestmentType.BUY, 10, 2000, daysAgo(400)),
        tx(InvestmentType.BUY, 2, 480, daysAgo(5)),
      ],
      sips: [],
    });

    expect(asset.getValue()).toBe(3000);
  });

  it('shows an implausible price as it is, not as a capped +100%', () => {
    const asset = new Asset({
      ...BASE,
      scriptValue: 10_940,
      scriptValueUpdatedAt: daysAgo(0),
      investments: [tx(InvestmentType.BUY, 38, 3800, daysAgo(100))],
      sips: [],
    });

    expect(asset.getValue()).toBe(10_940 * 38);
  });
});

describe('an asset whose script value is taken as one unit', () => {
  const scripted = (quantity: number) =>
    new Asset({
      ...BASE,
      scriptValue: 250,
      scriptValueUpdatedAt: daysAgo(10),
      investments: [tx(InvestmentType.BUY, quantity, 2000, daysAgo(400))],
      sips: [],
    });

  it('is flagged when no units are recorded, since a per-unit price would be one unit', () => {
    expect(scripted(0).isValuedAsOneUnit()).toBe(true);
  });

  it('is not flagged once units are recorded', () => {
    expect(scripted(8).isValuedAsOneUnit()).toBe(false);
  });

  it('is not flagged when a later hand-entered value is in effect', () => {
    const asset = new Asset({
      ...BASE,
      scriptValue: 250,
      scriptValueUpdatedAt: daysAgo(10),
      manualValue: 3000,
      manualValueUpdatedAt: daysAgo(2),
      investments: [tx(InvestmentType.BUY, 0, 2000, daysAgo(400))],
      sips: [],
    });
    expect(asset.isValuedAsOneUnit()).toBe(false);
  });
});

describe('how old the value is', () => {
  const valued = (days: number) =>
    new Asset({
      ...BASE,
      manualValue: 1000,
      manualValueUpdatedAt: daysAgo(days),
      investments: [tx(InvestmentType.BUY, 0, 800, daysAgo(500))],
      sips: [],
    });

  it('is stale once the recorded value is more than 90 days old', () => {
    expect(valued(91).isValueStale(new Date())).toBe(true);
  });

  it('is fresh within 90 days', () => {
    expect(valued(89).isValueStale(new Date())).toBe(false);
  });

  it('is never stale for a value that is computed, not recorded', () => {
    const fixed = new Asset({
      ...BASE,
      valueModel: ValueModel.FIXED_INCOME,
      interestRate: 7,
      investments: [tx(InvestmentType.BUY, 0, 800, daysAgo(500))],
      sips: [],
    });
    expect(fixed.isValueStale(new Date())).toBe(false);
  });
});

describe('a holding too young for a yearly rate', () => {
  const held = (firstBuyDaysAgo: number) =>
    new Asset({
      ...BASE,
      manualValue: 1100,
      manualValueUpdatedAt: daysAgo(1),
      investments: [tx(InvestmentType.BUY, 0, 1000, daysAgo(firstBuyDaysAgo))],
      sips: [],
    });

  it('counts its return from the first transaction when under a year old', () => {
    const asset = held(200);
    expect(asset.getReturnSince()).toEqual(asset.getTransactions()[0].date);
  });

  it('has a yearly rate once a year old at its valuation date', () => {
    expect(held(400).getReturnSince()).toBeUndefined();
  });

  it('keeps the yearly rate of a maturity-valued holding, which is solved to maturity', () => {
    const maturing = new Asset({
      ...BASE,
      valueModel: ValueModel.MATURITY_BASED,
      maturityAmount: 1500,
      maturityDate: daysAgo(-1000),
      investments: [tx(InvestmentType.BUY, 0, 1000, daysAgo(30))],
      sips: [],
    });
    expect(maturing.getReturnSince()).toBeUndefined();
  });
});

describe('Invested is the cost of what is still held (average cost)', () => {
  const withValue = (investments: Investment[], manualValue: number) =>
    new Asset({ ...BASE, manualValue, manualValueUpdatedAt: new Date(), investments, sips: [] });

  it('removes the average cost of the units sold, not the proceeds', () => {
    const asset = assetWith([
      tx(InvestmentType.BUY, 10, 1000, daysAgo(60)),
      tx(InvestmentType.BUY, 5, 600, daysAgo(45)),
      tx(InvestmentType.SELL, 4, 500, daysAgo(30)),
    ]);

    // 1600 for 15 units; 4 sold at 106.67 each.
    expect(asset.getTotalInvestedAmount()).toBeCloseTo((1600 * 11) / 15, 9);
    expect(asset.getRealisedGain()).toBeCloseTo(500 - (1600 * 4) / 15, 9);
    expect(asset.getAverageCost()).toBeCloseTo(1600 / 15, 9);
  });

  it('takes the average cost as it stood on the day of each sell', () => {
    const asset = assetWith([
      tx(InvestmentType.BUY, 10, 1000, daysAgo(60)),
      tx(InvestmentType.SELL, 5, 800, daysAgo(40)),
      tx(InvestmentType.BUY, 5, 1000, daysAgo(20)),
    ]);

    expect(asset.getTotalInvestedAmount()).toBeCloseTo(1500, 9);
    expect(asset.getRealisedGain()).toBeCloseTo(300, 9);
    expect(asset.getAverageCost()).toBeCloseTo(150, 9);
  });

  it('measures Gain and Return % on what is held, apart from the realised gain', () => {
    const asset = withValue(
      [tx(InvestmentType.BUY, 10, 1000, daysAgo(60)), tx(InvestmentType.SELL, 5, 800, daysAgo(30))],
      700
    );

    expect(asset.getProfitLoss()).toBeCloseTo(200, 9);
    expect(asset.getReturnPercent()).toBeCloseTo(40, 9);
    expect(asset.getRealisedGain()).toBeCloseTo(300, 9);
  });

  it('sells received units at the pool average, keeping received out of invested', () => {
    // 100 units received at 6,00,000 and 10 bought at 65,000; half the 110 sold for 4,40,000.
    const asset = withValue(
      [
        tx(InvestmentType.RECEIVED, 100, 600_000, daysAgo(800)),
        tx(InvestmentType.BUY, 10, 65_000, daysAgo(200)),
        tx(InvestmentType.SELL, 55, 440_000, daysAgo(10)),
      ],
      400_000
    );

    expect(asset.getTotalInvestedAmount()).toBeCloseTo(32_500, 6);
    expect(asset.getTotalReceivedAmount()).toBeCloseTo(300_000, 6);
    expect(asset.getRealisedGain()).toBeCloseTo(440_000 - 332_500, 6);
    expect(asset.getProfitLoss()).toBeCloseTo(400_000 - 332_500, 6);
  });

  it('gives the cost held as of a date', () => {
    const asset = assetWith([
      tx(InvestmentType.BUY, 10, 1000, daysAgo(60)),
      tx(InvestmentType.SELL, 4, 500, daysAgo(5)),
      tx(InvestmentType.BUY, 10, 2000, daysAgo(2)),
    ]);

    expect(asset.getTotalInvestedAmount(daysAgo(30))).toBe(1000);
    expect(asset.getTotalInvestedAmount(daysAgo(3))).toBeCloseTo(600, 9);
    expect(asset.getTotalInvestedAmount()).toBeCloseTo(2600, 9);
  });

  it('leaves nothing invested once fractional units are sold in full', () => {
    const asset = assetWith([
      tx(InvestmentType.BUY, 0.1, 100, daysAgo(400)),
      tx(InvestmentType.BUY, 0.1, 100, daysAgo(300)),
      tx(InvestmentType.BUY, 0.1, 100, daysAgo(200)),
      tx(InvestmentType.SELL, 0.3, 450, daysAgo(30)),
    ]);

    expect(asset.getTotalInvestedAmount()).toBe(0);
    expect(asset.getRealisedGain()).toBeCloseTo(150, 9);
    expect(asset.getAverageCost()).toBeUndefined();
  });

  it('reports no realised gain before any sell', () => {
    expect(assetWith([tx(InvestmentType.BUY, 10, 1000)]).getRealisedGain()).toBe(0);
  });

  it('without units, subtracts sell proceeds but never below zero, and has no realised gain', () => {
    const partly = assetWith([
      tx(InvestmentType.BUY, 0, 1000, daysAgo(60)),
      tx(InvestmentType.SELL, 0, 400, daysAgo(30)),
    ]);
    const atProfit = assetWith([
      tx(InvestmentType.BUY, 0, 1000, daysAgo(60)),
      tx(InvestmentType.SELL, 0, 1500, daysAgo(30)),
    ]);

    expect(partly.getTotalInvestedAmount()).toBe(600);
    expect(atProfit.getTotalInvestedAmount()).toBe(0);
    expect(partly.getRealisedGain()).toBeUndefined();
    expect(partly.getAverageCost()).toBeUndefined();
  });
});

describe('a sell recorded without units on an asset that records units', () => {
  const withBonusAfterAmountOnlyHistory = () =>
    new Asset({
      ...BASE,
      manualValue: 900,
      manualValueUpdatedAt: new Date(),
      investments: [
        tx(InvestmentType.BUY, 0, 1000, daysAgo(300)),
        tx(InvestmentType.SELL, 0, 400, daysAgo(200)),
        tx(InvestmentType.BUY, 10, 0, daysAgo(100)),
      ],
      sips: [],
    });

  it('lowers Invested by its proceeds, as when no units are recorded', () => {
    expect(withBonusAfterAmountOnlyHistory().getTotalInvestedAmount()).toBeCloseTo(600, 6);
  });

  it('books no realised gain, since the cost of what it sold is unknown', () => {
    expect(withBonusAfterAmountOnlyHistory().getRealisedGain()).toBeCloseTo(0, 6);
  });
});

describe('asset class', () => {
  it('keeps the class the row records', () => {
    const asset = new Asset({ ...BASE, assetClass: AssetClass.DEBT, investments: [], sips: [] });

    expect(asset.assetClass).toBe(AssetClass.DEBT);
    expect(asset.isAssetClassGuessed()).toBe(false);
  });

  it('guesses it from the category for a row saved before classes existed', () => {
    const asset = new Asset({ ...BASE, category: 'Index Fund', investments: [], sips: [] });

    expect(asset.assetClass).toBe(AssetClass.EQUITY);
    expect(asset.isAssetClassGuessed()).toBe(true);
  });

  it('counts toward allocation unless left out', () => {
    expect(assetWith([]).excludeFromAllocation).toBe(false);
    expect(
      new Asset({ ...BASE, excludeFromAllocation: true, investments: [], sips: [] })
        .excludeFromAllocation
    ).toBe(true);
  });
});

describe('account', () => {
  const withAccount = (account?: string) =>
    new Asset({ ...BASE, account, investments: [], sips: [] });

  it('reads as typed, without surrounding spaces', () => {
    expect(withAccount(' Vanguard ISA ').account).toBe('Vanguard ISA');
  });

  it('is absent when never set or left blank', () => {
    expect(withAccount().account).toBeUndefined();
    expect(withAccount('   ').account).toBeUndefined();
  });
});

describe('figures in the primary currency (yearly rates)', () => {
  // Rates in INR per GBP: 100 in 2020, 110 in 2023, 112 today.
  const converter = new CurrencyConverter(
    Currency.INR,
    new Map([[Currency.GBP, 112]]),
    Currency.INR,
    new Map([[Currency.GBP, { '2020': 100, '2023': 110 }]])
  );
  const on = (iso: string) => new Date(`${iso}T00:00:00Z`);

  function gbpAsset(investments: Investment[], manualValue?: number): Asset {
    return new Asset({
      ...BASE,
      currency: Currency.GBP,
      manualValue,
      manualValueUpdatedAt: manualValue === undefined ? undefined : new Date(),
      investments,
      sips: [],
    });
  }

  it('converts a buy in 2020 and a partial sell in 2023 at their own years', () => {
    const asset = gbpAsset(
      [
        tx(InvestmentType.BUY, 10, 1000, on('2020-06-01')),
        tx(InvestmentType.SELL, 4, 600, on('2023-06-01')),
      ],
      900
    );

    // Own currency, unchanged: 600 left at cost, 200 realised.
    expect(asset.getTotalInvestedAmount()).toBe(600);
    expect(asset.getRealisedGain()).toBe(200);
    // ₹100,000 bought; the sell takes 40% of it and realises 600 × 110 − 40,000.
    expect(asset.getTotalInvestedAmount(undefined, false, converter)).toBeCloseTo(60_000);
    expect(asset.getRealisedGain(converter)).toBeCloseTo(26_000);
    // Value at today's 112: 900 × 112 − 60,000.
    expect(asset.getProfitLoss(converter)).toBeCloseTo(40_800);
    expect(asset.getReturnPercent(converter)).toBeCloseTo(68);
  });

  it('converts an amount-only history the same way', () => {
    const asset = gbpAsset([
      tx(InvestmentType.BUY, 0, 1000, on('2020-06-01')),
      tx(InvestmentType.SELL, 0, 500, on('2023-06-01')),
    ]);
    expect(asset.getTotalInvestedAmount(undefined, false, converter)).toBeCloseTo(45_000);
  });

  it('measures the IRR in the primary currency, currency movement included', () => {
    const flat = new CurrencyConverter(
      Currency.INR,
      new Map([[Currency.GBP, 121]]),
      Currency.INR,
      new Map([[Currency.GBP, { '2000': 100, [String(new Date().getUTCFullYear() - 1)]: 100 }]])
    );
    const twoYearsAgo = new Date(Date.now() - 2 * 365.25 * 24 * 60 * 60 * 1000);
    // Worth what it cost in pounds; the pound rose 100 → 121 over two years: 10% a year in rupees.
    const asset = gbpAsset([tx(InvestmentType.BUY, 0, 1000, twoYearsAgo)], 1000);
    expect(asset.getIRR()).toBeCloseTo(0, 0);
    expect(asset.getPrimaryIRR(flat)).toBeCloseTo(10, 0);
  });

  it('keeps the own IRR for an asset already in the primary currency', () => {
    const asset = new Asset({
      ...BASE,
      manualValue: 1500,
      manualValueUpdatedAt: new Date(),
      investments: [tx(InvestmentType.BUY, 0, 1000, daysAgo(800))],
      sips: [],
    });
    expect(asset.getPrimaryIRR(converter)).toBe(asset.getIRR());
  });

  it('measures a stale market price to its valuation date, as the own IRR does', () => {
    const flat = new CurrencyConverter(Currency.INR, new Map([[Currency.GBP, 100]]));
    const valued = daysAgo(400);
    const asset = new Asset({
      ...BASE,
      currency: Currency.GBP,
      manualValue: 1500,
      manualValueUpdatedAt: valued,
      investments: [tx(InvestmentType.BUY, 0, 1000, daysAgo(1200))],
      sips: [],
    });
    expect(asset.getPrimaryIRR(flat)).toBeCloseTo(asset.getIRR()!, 1);
  });

  it('keeps a young deposit at its yearly rate rather than the plain return', () => {
    const asset = new Asset({
      ...BASE,
      currency: Currency.GBP,
      valueModel: ValueModel.FIXED_INCOME,
      interestRate: 7,
      investments: [tx(InvestmentType.BUY, 0, 1000, daysAgo(90))],
      sips: [],
    });
    expect(asset.getPrimaryIRR(converter)).toBe(7);
  });

  it('has no primary IRR for a currency with no rate', () => {
    const asset = new Asset({
      ...BASE,
      currency: Currency.USD,
      manualValue: 1500,
      manualValueUpdatedAt: new Date(),
      investments: [tx(InvestmentType.BUY, 0, 1000, daysAgo(800))],
      sips: [],
    });
    expect(asset.getPrimaryIRR(converter)).toBeUndefined();
  });
});

describe('stored year-end values', () => {
  const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
  const thisYear = new Date().getUTCFullYear();
  const lastYear = thisYear - 1;
  const buy = (amount: number, iso: string, quantity = 0) =>
    new Investment({
      id: undefined,
      assetId: 1,
      type: InvestmentType.BUY,
      quantity,
      totalAmount: amount,
      date: day(iso),
    });
  const sell = (amount: number, iso: string, quantity: number) =>
    new Investment({
      id: undefined,
      assetId: 1,
      type: InvestmentType.SELL,
      quantity,
      totalAmount: amount,
      date: day(iso),
    });
  const make = (fields: Partial<IAsset>, investments: Investment[]) =>
    new Asset({ ...BASE, ...fields, investments, sips: [] });
  const recorded = {
    manualValue: 2000,
    manualValueUpdatedAt: new Date(Date.UTC(thisYear, 0, 15)),
  };
  const flows = [buy(1000, '2021-03-01'), buy(500, '2023-06-01')];

  it('leaves every figure as it was with no stored year', () => {
    const plain = make(recorded, flows);
    const empty = make({ ...recorded, yearEndValues: {} }, flows);
    for (const iso of ['2021-12-31', '2022-06-30', '2023-12-31', '2024-12-31'])
      expect(empty.getValueOn(day(iso))).toBe(plain.getValueOn(day(iso)));
    expect(empty.getValue()).toBe(plain.getValue());
  });

  it('passes exactly through each stored year', () => {
    const asset = make({ ...recorded, yearEndValues: { 2022: 900, 2023: 1700 } }, flows);
    expect(asset.getValueOn(day('2022-12-31'))).toBeCloseTo(900, 6);
    expect(asset.getValueOn(day('2023-12-31'))).toBeCloseTo(1700, 6);
  });

  it('shows a real fall between two stored years', () => {
    const asset = make({ ...recorded, yearEndValues: { 2022: 900, 2023: 1700 } }, flows);
    // 1000 in, worth 900 at the end of 2022: the curve dips under the money put in.
    expect(asset.getValueOn(day('2022-12-31'))).toBeLessThan(1000);
    const midYear = asset.getValueOn(day('2023-06-01'))!;
    expect(midYear).toBeGreaterThan(900 + 500);
    expect(midYear).toBeLessThan(1700);
  });

  it('starts from nothing before the first stored year', () => {
    const asset = make({ ...recorded, yearEndValues: { 2022: 900 } }, flows);
    expect(asset.getValueOn(day('2021-02-28'))).toBe(0);
    expect(asset.getValueOn(day('2021-03-01'))).toBeCloseTo(1000, 6);
  });

  it('ignores a stored year before the first transaction', () => {
    const asset = make({ ...recorded, yearEndValues: { 2019: 5000, 2022: 900 } }, flows);
    expect(asset.getValueOn(day('2020-12-31'))).toBe(0);
    expect(asset.getValueOn(day('2021-03-01'))).toBeCloseTo(1000, 6);
  });

  it('reads 0 after every unit is sold, whatever a later year says', () => {
    const asset = make({ ...recorded, yearEndValues: { 2022: 900, 2023: 50 } }, [
      buy(1000, '2021-03-01', 10),
      sell(950, '2023-03-01', 10),
    ]);
    expect(asset.getValueOn(day('2023-06-30'))).toBe(0);
  });

  it('takes a stored last year as the latest value when it is newer than the manual one', () => {
    const asset = make(
      {
        manualValue: 1000,
        manualValueUpdatedAt: new Date(Date.UTC(lastYear, 5, 30)),
        yearEndValues: { [lastYear]: 1800 },
      },
      [buy(1000, '2021-03-01'), buy(100, `${thisYear}-01-02`)]
    );
    expect(asset.getMarketValueDate()).toEqual(new Date(Date.UTC(lastYear, 11, 31)));
    expect(asset.getMarketValue()).toBe(1800);
    // Money added since is counted, never grown.
    expect(asset.getValue()).toBe(1900);
    // The older manual value is still a real point the curve passes through.
    expect(asset.getValueOn(new Date(Date.UTC(lastYear, 5, 30)))).toBeCloseTo(1000, 6);
  });

  it('keeps a script price as the latest value when it is newer than the stored year', () => {
    const asset = make(
      {
        script: 'x',
        scriptValue: 30,
        scriptValueUpdatedAt: new Date(),
        yearEndValues: { [lastYear]: 1800 },
      },
      [buy(1000, '2021-03-01', 50)]
    );
    expect(asset.getMarketValue()).toBe(1500);
    expect(asset.getValueOn(new Date(Date.UTC(lastYear, 11, 31)))).toBeCloseTo(1800, 6);
  });

  it('stays at the recorded value for an asset with no transactions', () => {
    const asset = make({ ...recorded, yearEndValues: { 2022: 900 } }, []);
    expect(asset.getValueOn(day('2022-12-31'))).toBe(2000);
  });

  describe('on a maturity-based policy', () => {
    const policy = {
      valueModel: ValueModel.MATURITY_BASED,
      maturityAmount: 5000,
      maturityDate: day('2024-06-30'),
    };
    const premiums = [buy(1000, '2020-01-01'), buy(1000, '2021-01-01'), buy(1000, '2022-01-01')];

    it('leaves a matured policy worth its maturity amount', () => {
      const plain = make(policy, premiums);
      const stored = make({ ...policy, yearEndValues: { 2022: 3100 } }, premiums);
      expect(stored.getValue()).toBe(plain.getValue());
      expect(stored.getValueOn(day('2022-12-31'))).toBeCloseTo(3100, 6);
      expect(stored.getValueOn(day('2024-06-30'))).toBeCloseTo(5000, 6);
    });
  });

  describe('getMissingYearEnds', () => {
    const today = new Date(Date.UTC(2026, 5, 1));

    it('lists closed years from the first transaction without a stored value', () => {
      const asset = make({ yearEndValues: { 2022: 900 } }, [buy(1000, '2021-03-01')]);
      expect(asset.getMissingYearEnds(today)).toEqual([2021, 2023, 2024, 2025]);
    });

    it('stops the year before a sell that closed the asset', () => {
      const asset = make({}, [buy(1000, '2021-03-01', 10), sell(1200, '2024-03-01', 10)]);
      expect(asset.getMissingYearEnds(today)).toEqual([2021, 2022, 2023]);
    });

    it('stops the year before maturity', () => {
      const asset = make(
        {
          valueModel: ValueModel.MATURITY_BASED,
          maturityAmount: 5000,
          maturityDate: day('2024-06-30'),
        },
        [buy(1000, '2021-03-01')]
      );
      expect(asset.getMissingYearEnds(today)).toEqual([2021, 2022, 2023]);
    });

    it('lists none for a fixed deposit or an asset with no transactions', () => {
      const deposit = make({ valueModel: ValueModel.FIXED_INCOME, interestRate: 7 }, [
        buy(1000, '2021-03-01'),
      ]);
      expect(deposit.getMissingYearEnds(today)).toEqual([]);
      expect(make({}, []).getMissingYearEnds(today)).toEqual([]);
    });
  });
});

describe('Asset split with a stored per-unit price', () => {
  // #57: 10 @100, 10 @120, then a 1:5 split (80 extra units at ₹0).
  const holding = (extra: Investment[] = []) => [
    tx(InvestmentType.BUY, 10, 1000, daysAgo(730)),
    tx(InvestmentType.BUY, 10, 1200, daysAgo(365)),
    tx(InvestmentType.BUY, 80, 0, daysAgo(10)),
    ...extra,
  ];
  const priced = (scriptValue: number, on: Date, extra: Investment[] = []) =>
    new Asset({
      ...BASE,
      script: 'x',
      scriptValue,
      scriptValueUpdatedAt: on,
      investments: holding(extra),
      sips: [],
    });

  it('scales a price fetched before the split by the split ratio', () => {
    const asset = priced(150, daysAgo(20));
    expect(asset.getMarketValue()).toBeCloseTo(3000);
    expect(asset.getValue()).toBeCloseTo(3000);
  });

  it('values units bought after the split at the scaled price', () => {
    const asset = priced(150, daysAgo(20), [tx(InvestmentType.BUY, 10, 300, daysAgo(5))]);
    expect(asset.getValue()).toBeCloseTo(3300);
  });

  it('takes the ratio from the units before the split day, whatever the same-day order', () => {
    // A sell stored before the split on the same day must not shrink the ratio to 10/90.
    const day = daysAgo(10);
    const asset = new Asset({
      ...BASE,
      script: 'x',
      scriptValue: 150,
      scriptValueUpdatedAt: daysAgo(20),
      investments: [
        tx(InvestmentType.BUY, 20, 2200, daysAgo(400)),
        tx(InvestmentType.SELL, 10, 300, day),
        tx(InvestmentType.BUY, 80, 0, day),
      ],
      sips: [],
    });
    expect(asset.getValue()).toBeCloseTo(150 * (20 / 100) * 90);
  });

  it('leaves a price fetched after the split as it is', () => {
    const asset = priced(30, daysAgo(1));
    expect(asset.getMarketValue()).toBeCloseTo(3000);
    expect(asset.getValue()).toBeCloseTo(3000);
  });
});

describe('Asset.getUnitsOn', () => {
  it('counts units held by the end of the day, undefined without units', () => {
    const asset = assetWith([
      tx(InvestmentType.BUY, 10, 1000, new Date(Date.UTC(2024, 5, 1))),
      tx(InvestmentType.BUY, 5, 0, new Date(Date.UTC(2024, 11, 31))),
      tx(InvestmentType.SELL, 3, 400, new Date(Date.UTC(2025, 2, 1))),
    ]);
    expect(asset.getUnitsOn(new Date(Date.UTC(2023, 11, 31)))).toBe(0);
    expect(asset.getUnitsOn(new Date(Date.UTC(2024, 11, 31)))).toBe(15);
    expect(asset.getUnitsOn(new Date(Date.UTC(2025, 11, 31)))).toBe(12);
    expect(assetWith([tx(InvestmentType.BUY, 0, 1000)]).getUnitsOn(new Date())).toBeUndefined();
  });
});
