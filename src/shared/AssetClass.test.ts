import { describe, expect, it } from 'vitest';
import { AssetClass, assetClassForCategory } from './AssetClass';

describe('assetClassForCategory', () => {
  it('maps the old vehicle categories onto the class they hold', () => {
    expect(assetClassForCategory('Index Fund')).toBe(AssetClass.EQUITY);
    expect(assetClassForCategory('Mutual Funds')).toBe(AssetClass.EQUITY);
    expect(assetClassForCategory('Stock')).toBe(AssetClass.EQUITY);
    expect(assetClassForCategory('Fixed Deposit')).toBe(AssetClass.DEBT);
    expect(assetClassForCategory('Cryptocurrency')).toBe(AssetClass.CRYPTO);
  });

  it('keeps a category that is already a class', () => {
    expect(assetClassForCategory('Real Estate')).toBe(AssetClass.REAL_ESTATE);
    expect(assetClassForCategory('Gold')).toBe(AssetClass.GOLD);
  });

  it('calls a wrapper or an unknown label Other, to be reviewed', () => {
    expect(assetClassForCategory('Pension')).toBe(AssetClass.OTHER);
    expect(assetClassForCategory('Ancestral land')).toBe(AssetClass.OTHER);
  });
});
