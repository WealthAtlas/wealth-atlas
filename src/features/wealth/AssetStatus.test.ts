import { describe, expect, it } from 'vitest';
import { Currency } from '@/shared/Currency';
import { Asset, IAsset } from './Asset';
import { findPossibleDuplicates } from './AssetDuplicates';
import { Investment, InvestmentType } from './Investment';
import { ValueModel } from './ValueModel';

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

const ON = new Date('2026-06-15T10:00:00Z');

function tx(type: InvestmentType, quantity: number | undefined, totalAmount: number, day: string) {
  return new Investment({
    id: undefined,
    assetId: 1,
    type,
    quantity,
    totalAmount,
    date: new Date(`${day}T00:00:00Z`),
  });
}

function asset(fields: Partial<IAsset>, investments: Investment[] = []): Asset {
  return new Asset({ ...BASE, ...fields, investments, sips: [] });
}

describe('Asset.getStatus', () => {
  it('is active while units are held', () => {
    const held = asset({}, [
      tx(InvestmentType.BUY, 10, 1000, '2025-01-10'),
      tx(InvestmentType.SELL, 4, 500, '2025-06-10'),
    ]);
    expect(held.getStatus(ON)).toBe('active');
  });

  it('is closed once every recorded unit is sold, fractions included', () => {
    const sold = asset({}, [
      tx(InvestmentType.BUY, 0.1, 10, '2025-01-10'),
      tx(InvestmentType.BUY, 0.2, 20, '2025-02-10'),
      tx(InvestmentType.SELL, 0.3, 40, '2025-06-10'),
    ]);
    expect(sold.getStatus(ON)).toBe('closed');
  });

  it('is closed when no units are recorded, it was sold and its value is recorded as 0', () => {
    const sold = asset({ manualValue: 0, manualValueUpdatedAt: new Date('2025-07-01') }, [
      tx(InvestmentType.BUY, undefined, 1000, '2025-01-10'),
      tx(InvestmentType.SELL, undefined, 1200, '2025-06-10'),
    ]);
    expect(sold.getStatus(ON)).toBe('closed');
  });

  it('stays active at a value of 0 with no sale: a total loss is still held', () => {
    const wiped = asset({ manualValue: 0, manualValueUpdatedAt: new Date('2025-07-01') }, [
      tx(InvestmentType.BUY, undefined, 1000, '2025-01-10'),
    ]);
    expect(wiped.getStatus(ON)).toBe('active');
  });

  it('stays active with no transactions and no value', () => {
    expect(asset({}).getStatus(ON)).toBe('active');
  });

  it('is matured for a deposit or policy on and after its maturity day', () => {
    const deposit = (maturityDate: string, valueModel: ValueModel) =>
      asset(
        {
          valueModel,
          interestRate: 7,
          maturityAmount: 1500,
          maturityDate: new Date(`${maturityDate}T00:00:00Z`),
        },
        [tx(InvestmentType.BUY, undefined, 1000, '2020-01-10')]
      );
    expect(deposit('2026-06-15', ValueModel.FIXED_INCOME).getStatus(ON)).toBe('matured');
    expect(deposit('2026-01-01', ValueModel.MATURITY_BASED).getStatus(ON)).toBe('matured');
    expect(deposit('2026-06-16', ValueModel.FIXED_INCOME).getStatus(ON)).toBe('active');
  });

  it('never matures a market-priced asset, whatever its maturity date', () => {
    const market = asset({ maturityDate: new Date('2020-01-01T00:00:00Z') }, [
      tx(InvestmentType.BUY, 1, 100, '2019-01-10'),
    ]);
    expect(market.getStatus(ON)).toBe('active');
  });
});

describe('findPossibleDuplicates', () => {
  it('finds names equal after trimming and ignoring case', () => {
    const found = findPossibleDuplicates([
      { name: 'HSBC FTSE 100', isin: undefined },
      { name: ' hsbc ftse 100 ', isin: undefined },
      { name: 'Gold', isin: undefined },
    ]);
    expect(found).toEqual([
      {
        by: 'name',
        assets: [
          { name: 'HSBC FTSE 100', isin: undefined },
          { name: ' hsbc ftse 100 ', isin: undefined },
        ],
      },
    ]);
  });

  it('finds a shared ISIN under different names, and ignores blank ISINs', () => {
    const found = findPossibleDuplicates([
      { name: 'HUKX', isin: 'IE00B42TW061' },
      { name: 'HSBC FTSE 100 ETF', isin: 'ie00b42tw061 ' },
      { name: 'Land', isin: '' },
      { name: 'Jewellery', isin: ' ' },
    ]);
    expect(found).toHaveLength(1);
    expect(found[0].by).toBe('ISIN');
    expect(found[0].assets.map(a => a.name)).toEqual(['HUKX', 'HSBC FTSE 100 ETF']);
  });

  it('reports a group once when it matches by both name and ISIN', () => {
    const found = findPossibleDuplicates([
      { name: 'HUKX', isin: 'IE00B42TW061' },
      { name: 'hukx', isin: 'IE00B42TW061' },
    ]);
    expect(found).toHaveLength(1);
    expect(found[0].by).toBe('name');
  });

  it('finds nothing among distinct assets', () => {
    expect(
      findPossibleDuplicates([
        { name: 'A', isin: 'X1' },
        { name: 'B', isin: 'X2' },
      ])
    ).toEqual([]);
  });
});
