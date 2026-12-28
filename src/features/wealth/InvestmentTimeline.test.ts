import { describe, expect, it } from 'vitest';
import { Currency } from '@/shared/Currency';
import { CurrencyConverter } from '@/shared/CurrencyConverter';
import { Asset } from './Asset';
import { Investment, InvestmentType } from './Investment';
import { computeAssetHistory } from './InvestmentTimeline';
import { ValueModel } from './ValueModel';

const TODAY = new Date('2026-03-15');

function usdFund(manualValue: number): Asset {
  return new Asset({
    id: 1,
    name: 'Fund',
    description: '',
    assetClass: 'Equity',
    currency: Currency.USD,
    valueModel: ValueModel.MARKET_BASED,
    interestRate: undefined,
    maturityDate: undefined,
    maturityAmount: undefined,
    manualValue,
    manualValueUpdatedAt: TODAY,
    script: undefined,
    scriptValue: undefined,
    scriptValueUpdatedAt: undefined,
    investments: [
      new Investment({
        id: 1,
        assetId: 1,
        type: InvestmentType.BUY,
        quantity: 0,
        totalAmount: 100,
        date: new Date('2026-01-10'),
      }),
    ],
    sips: [],
  });
}

describe('computeAssetHistory', () => {
  it('is in the primary currency when the asset has a rate', () => {
    const converter = new CurrencyConverter(Currency.INR, new Map([[Currency.USD, 88]]));
    const history = computeAssetHistory(usdFund(120), converter, TODAY);
    expect(history.currency).toBe(Currency.INR);
    expect(history.months.map(month => month.amount)).toEqual([8800, 0, 0]);
    expect(history.timeline.at(-1)).toMatchObject({
      cumulativeInvested: 8800,
      cumulativeValue: 120 * 88,
    });
  });

  it('stays in its own currency with no rate, rather than reading as 0', () => {
    const converter = new CurrencyConverter(Currency.INR, new Map());
    const history = computeAssetHistory(usdFund(120), converter, TODAY);
    expect(history.currency).toBe(Currency.USD);
    expect(history.timeline.at(-1)).toMatchObject({
      cumulativeInvested: 100,
      cumulativeValue: 120,
    });
  });
});
