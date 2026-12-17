import { describe, expect, it } from 'vitest';
import { IAsset } from './Asset';
import { IInvestment, InvestmentType } from './Investment';
import { ValueModel } from './ValueModel';
import { Currency } from '@/shared/Currency';
import { IAssetClass } from '@/shared/Settings';
import {
  validateGoalAllocations,
  validateAsset,
  validateInvestment,
  validateAssetClasses,
  validateScript,
  isIsin,
} from './EntityValidators';
import { issueFor, isValid } from '@/shared/ValidationIssue';

const MARKET_ASSET: IAsset = {
  id: 1,
  name: 'Nifty 50 Index',
  description: '',
  assetClass: 'Equity',
  category: 'Index Fund',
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

describe('validateAsset', () => {
  it('accepts a well-formed market-based asset', () => {
    expect(validateAsset(MARKET_ASSET)).toEqual([]);
  });

  it('accepts a missing ISIN and a valid one, and rejects a typo by its check digit', () => {
    expect(validateAsset({ ...MARKET_ASSET, isin: undefined })).toEqual([]);
    for (const isin of ['INF879O01027', 'INE002A01018', 'US0378331005', 'GB0002634946']) {
      expect(isIsin(isin)).toBe(true);
    }
    expect(isIsin('US0378331006')).toBe(false);
    expect(isIsin('inf879o01027')).toBe(false);
    expect(issueFor(validateAsset({ ...MARKET_ASSET, isin: 'INF879O01028' }), 'isin')).toContain(
      'check digit'
    );
  });

  it('requires an asset class, whatever its name', () => {
    expect(validateAsset({ ...MARKET_ASSET, assetClass: 'Pension' })).toEqual([]);
    expect(issueFor(validateAsset({ ...MARKET_ASSET, assetClass: undefined }), 'assetClass')).toBe(
      'Asset class is required'
    );
  });

  it('takes year-end values only for closed years, as a number of 0 or more', () => {
    const thisYear = new Date().getUTCFullYear();
    const withYears = (yearEndValues: Record<string, number>) =>
      issueFor(validateAsset({ ...MARKET_ASSET, yearEndValues }), 'yearEndValues');
    expect(withYears({ [thisYear - 1]: 0, [thisYear - 2]: 100 })).toBeUndefined();
    expect(withYears({ [thisYear]: 100 })).toContain('latest value');
    expect(withYears({ [thisYear + 1]: 100 })).toContain('latest value');
    expect(withYears({ '20x3': 100 })).toContain('year');
    for (const bad of [-1, NaN, Infinity]) expect(withYears({ 2020: bad })).toContain('0 or more');
  });

  it('rejects a blank or whitespace-only name', () => {
    const issues = validateAsset({ ...MARKET_ASSET, name: '   ' });
    expect(issueFor(issues, 'name')).toBe('Name is required');
  });

  it('rejects a currency that is not a supported code', () => {
    const issues = validateAsset({ ...MARKET_ASSET, currency: '₹' as Currency });
    expect(issueFor(issues, 'currency')).toContain('Unsupported currency');
  });

  it('requires an interest rate for fixed income assets', () => {
    const issues = validateAsset({ ...MARKET_ASSET, valueModel: ValueModel.FIXED_INCOME });
    expect(issueFor(issues, 'interestRate')).toBeDefined();

    const withRate = validateAsset({
      ...MARKET_ASSET,
      valueModel: ValueModel.FIXED_INCOME,
      interestRate: 7.5,
    });
    expect(isValid(withRate)).toBe(true);
  });

  it('takes an optional maturity date on a fixed income asset, but not an unusable one', () => {
    const fd = { ...MARKET_ASSET, valueModel: ValueModel.FIXED_INCOME, interestRate: 7.5 };
    expect(isValid(validateAsset(fd))).toBe(true);
    expect(isValid(validateAsset({ ...fd, maturityDate: new Date('2030-03-31') }))).toBe(true);
    expect(issueFor(validateAsset({ ...fd, maturityDate: new Date('nope') }), 'maturityDate')).toBe(
      'Maturity date is not a valid date'
    );
  });

  it('requires both maturity date and amount for maturity-based assets', () => {
    const issues = validateAsset({ ...MARKET_ASSET, valueModel: ValueModel.MATURITY_BASED });
    expect(issueFor(issues, 'maturityDate')).toBeDefined();
    expect(issueFor(issues, 'maturityAmount')).toBeDefined();

    const complete = validateAsset({
      ...MARKET_ASSET,
      valueModel: ValueModel.MATURITY_BASED,
      maturityDate: new Date('2030-01-01'),
      maturityAmount: 250_000,
    });
    expect(isValid(complete)).toBe(true);
  });

  it('does not demand an interest rate from a market-based asset', () => {
    expect(issueFor(validateAsset(MARKET_ASSET), 'interestRate')).toBeUndefined();
  });
});

describe('validateInvestment', () => {
  const BUY: IInvestment = {
    id: undefined,
    assetId: 1,
    type: InvestmentType.BUY,
    quantity: 10,
    totalAmount: 1000,
    date: new Date('2024-01-15'),
  };

  it('accepts a well-formed transaction', () => {
    expect(validateInvestment(BUY)).toEqual([]);
  });

  it('rejects a negative amount', () => {
    expect(issueFor(validateInvestment({ ...BUY, totalAmount: -1 }), 'totalAmount')).toBeDefined();
  });

  it('accepts a zero-amount buy that only adds units (a split or bonus)', () => {
    expect(validateInvestment({ ...BUY, totalAmount: 0, quantity: 5 })).toEqual([]);
  });

  it('rejects a zero-amount buy with no units', () => {
    expect(
      issueFor(validateInvestment({ ...BUY, totalAmount: 0, quantity: 0 }), 'totalAmount')
    ).toBeDefined();
    expect(
      issueFor(validateInvestment({ ...BUY, totalAmount: 0, quantity: undefined }), 'totalAmount')
    ).toBeDefined();
  });

  it('rejects a zero amount on a sell or a receipt', () => {
    for (const type of [InvestmentType.SELL, InvestmentType.RECEIVED]) {
      expect(
        issueFor(validateInvestment({ ...BUY, type, totalAmount: 0 }), 'totalAmount')
      ).toBeDefined();
    }
  });

  it('rejects a negative quantity and points at the sell type instead', () => {
    const issues = validateInvestment({ ...BUY, quantity: -10 });
    expect(issueFor(issues, 'quantity')).toContain('sell');
  });

  it('accepts a sell with positive values', () => {
    expect(validateInvestment({ ...BUY, type: InvestmentType.SELL })).toEqual([]);
  });

  it('rejects an invalid date', () => {
    expect(issueFor(validateInvestment({ ...BUY, date: new Date('x') }), 'date')).toBeDefined();
  });

  it('requires an owning asset', () => {
    expect(issueFor(validateInvestment({ ...BUY, assetId: 0 }), 'assetId')).toBeDefined();
  });
});

describe('validateAssetClasses', () => {
  const messages = (classes: IAssetClass[], inUse: string[] = []) =>
    validateAssetClasses(classes, inUse).map(issue => issue.message);

  it('accepts any names, with or without a target, up to 100% in all', () => {
    expect(
      messages([
        { category: 'Equity', targetPercent: 60, bandPercent: 5 },
        { category: 'Pension', targetPercent: 40 },
        { category: 'Crypto', targetPercent: 0 },
        { category: 'Art' },
      ])
    ).toEqual([]);
  });

  it('rejects targets adding up to more than 100, which cannot be held', () => {
    expect(
      messages([
        { category: 'Equity', targetPercent: 80 },
        { category: 'Debt', targetPercent: 50 },
      ])
    ).toEqual(['Targets add up to 130%, which is more than 100%']);
  });

  it('rejects a missing name, and the same name in another case', () => {
    expect(messages([{ category: '' }])).toHaveLength(1);
    expect(messages([{ category: ' Gold' }])).toHaveLength(1);
    expect(messages([{ category: 'Gold' }, { category: 'gold' }])).toEqual([
      '"gold" is listed more than once',
    ]);
  });

  it('rejects a percentage outside 0-100, or sent as text', () => {
    expect(messages([{ category: 'Gold', targetPercent: -1 }])).toHaveLength(1);
    expect(messages([{ category: 'Gold', targetPercent: NaN }])).toHaveLength(1);
    expect(messages([{ category: 'Gold', targetPercent: '60' as unknown as number }])).toHaveLength(
      1
    );
    expect(messages([{ category: 'Gold', targetPercent: 10, bandPercent: 200 }])).toHaveLength(1);
  });

  it('refuses to drop a class an asset still uses', () => {
    expect(messages([{ category: 'Equity' }], ['Equity', 'Gold', 'Gold'])).toEqual([
      '"Gold" is still used by 2 assets: keep it on the list, or move them to another class first',
    ]);
  });
});

describe('validateGoalAllocations', () => {
  it('accepts any share in (0, 100]: other goals may claim the same asset too', () => {
    expect(isValid(validateGoalAllocations([{ assetId: 1, percentage: 80 }]))).toBe(true);
    expect(isValid(validateGoalAllocations([{ assetId: 1, percentage: 100 }]))).toBe(true);
  });

  it('refuses a share outside (0, 100] and names the asset', () => {
    expect(isValid(validateGoalAllocations([{ assetId: 1, percentage: 0 }]))).toBe(false);
    const issues = validateGoalAllocations([{ assetId: 1, percentage: 101 }], () => 'Index Fund');
    expect(issueFor(issues, 'allocationPercentage')).toBe(
      'Allocation of Index Fund must be more than 0% and at most 100%'
    );
  });
});

describe('validateScript', () => {
  it('accepts an empty script and one exporting getValue', () => {
    expect(validateScript('')).toBeNull();
    expect(validateScript('exports.getValue = async () => 1;')).toBeNull();
  });

  it('flags a script without getValue', () => {
    expect(validateScript('return 1;')).toBe('Script should export a getValue function');
  });
});
