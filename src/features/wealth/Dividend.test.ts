import { describe, expect, it } from 'vitest';
import { Currency } from '@/shared/Currency';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { Asset, IAsset } from './Asset';
import { computeAssetPortfolioTotals } from './AssetService';
import { validateInvestment } from './EntityValidators';
import { Investment, InvestmentType, summariseTransactions } from './Investment';
import { ValueModel } from './ValueModel';

function daysAgo(days: number): Date {
  const date = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function tx(type: InvestmentType, amount: number, date: Date, quantity?: number): Investment {
  return new Investment({
    id: undefined,
    assetId: 1,
    type,
    quantity,
    totalAmount: amount,
    date,
  });
}

/** 10 units bought for 1000 two years ago, priced at `price` today. */
function holding(extra: Investment[], price = 110, currency = Currency.INR): Asset {
  const base: IAsset = {
    id: 1,
    name: 'Payer',
    description: '',
    category: 'Stock',
    currency,
    valueModel: ValueModel.MARKET_BASED,
    interestRate: undefined,
    maturityDate: undefined,
    maturityAmount: undefined,
    manualValue: undefined,
    manualValueUpdatedAt: undefined,
    script: undefined,
    scriptValue: price,
    scriptValueUpdatedAt: new Date(),
  };
  const buy = tx(InvestmentType.BUY, 1000, daysAgo(730), 10);
  return new Asset({ ...base, investments: [buy, ...extra], sips: [] });
}

const paid = tx(InvestmentType.DIVIDEND, 50, daysAgo(365));
const converter = new CurrencyConverter(Currency.INR, new Map());

describe('a dividend', () => {
  it('leaves units, cost and value as they were', () => {
    const asset = holding([paid]);

    expect(asset.getTotalQty()).toBe(10);
    expect(asset.getTotalInvestedAmount()).toBe(1000);
    expect(asset.getAverageCost()).toBe(100);
    expect(asset.getValue()).toBe(1100);
    expect(asset.getRealisedGain()).toBe(0);
  });

  it('does not change the value on any past date', () => {
    for (const days of [700, 365, 100]) {
      expect(holding([paid]).getValueOn(daysAgo(days))).toBeCloseTo(
        holding([]).getValueOn(daysAgo(days))!,
        6
      );
    }
  });

  it('counts in gain, return % and IRR', () => {
    const asset = holding([paid]);

    expect(asset.getDividends()).toBe(50);
    expect(asset.getProfitLoss()).toBe(150);
    expect(asset.getReturnPercent()).toBeCloseTo(15, 6);
    expect(asset.getIRR()!).toBeGreaterThan(holding([]).getIRR()!);
  });

  it('is not part of the rate the holding grows at', () => {
    expect(holding([paid]).getGrowthRate()).toBeCloseTo(holding([]).getIRR()!, 6);
  });

  it('counts toward the return after everything is sold, without reopening the holding', () => {
    const sold = tx(InvestmentType.SELL, 1000, daysAgo(100), 10);
    const late = tx(InvestmentType.DIVIDEND, 50, daysAgo(10));
    const asset = holding([sold, late]);

    expect(asset.getStatus(new Date())).toBe('closed');
    // Gain only: the solver answers 0% for any value of 0, dividends or not.
    expect(asset.getProfitLoss()).toBe(50);
  });

  it('counts in the IRR when paid after the last recorded value', () => {
    const manual = (extra: Investment[]) =>
      new Asset({
        ...holding([]),
        scriptValue: undefined,
        scriptValueUpdatedAt: undefined,
        manualValue: 1100,
        manualValueUpdatedAt: daysAgo(200),
        investments: [tx(InvestmentType.BUY, 1000, daysAgo(730), 10), ...extra],
        sips: [],
      });
    const later = tx(InvestmentType.DIVIDEND, 50, daysAgo(10));

    expect(manual([later]).getIRR()!).toBeGreaterThan(manual([]).getIRR()!);
    expect(manual([later]).getValue()).toBe(1100);
  });

  it('stays out of the portfolio gain, as the realised gain of a sale does', () => {
    const totals = computeAssetPortfolioTotals([holding([paid])], converter);

    expect(totals.totalProfitLoss).toBe(100);
    expect(totals.totalInvested).toBe(1000);
  });

  it('is summarised on its own, not as a sale', () => {
    const summary = summariseTransactions([paid]);

    expect(summary).toMatchObject({ dividends: 1, dividendTotal: 50, sells: 0, buys: 0 });
  });

  it('needs an amount and records no units', () => {
    const row = { id: undefined, assetId: 1, date: daysAgo(1), type: InvestmentType.DIVIDEND };

    expect(validateInvestment({ ...row, quantity: 0, totalAmount: 50 })).toEqual([]);
    expect(validateInvestment({ ...row, quantity: undefined, totalAmount: 0 })).toHaveLength(1);
    expect(validateInvestment({ ...row, quantity: 2, totalAmount: 50 })).toMatchObject([
      { field: 'quantity' },
    ]);
  });

  it('leaves the past of a holding with only a recorded value', () => {
    const recorded = (investments: Investment[]) =>
      new Asset({ ...holding([]), investments, sips: [] });

    expect(recorded([paid]).getValueOn(daysAgo(500))).toBe(recorded([]).getValueOn(daysAgo(500)));
  });

  it('asks for no year-end after the holding was sold, however late it is paid', () => {
    const sold = tx(InvestmentType.SELL, 1000, daysAgo(1100), 10);
    const bought = tx(InvestmentType.BUY, 1000, daysAgo(2000), 10);
    const sale = (extra: Investment[]) =>
      new Asset({ ...holding([]), investments: [bought, sold, ...extra], sips: [] });
    const late = tx(InvestmentType.DIVIDEND, 50, daysAgo(10));

    expect(sale([late]).getMissingYearEnds(new Date())).toEqual(
      sale([]).getMissingYearEnds(new Date())
    );
  });
});
