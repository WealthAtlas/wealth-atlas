import { describe, expect, it } from 'vitest';
import { AssetCategory } from '@/shared/AssetCategory';
import { defaultValueModel, ValueModel } from './ValueModel';

describe('defaultValueModel', () => {
  it('prices a fixed deposit from its interest rate', () => {
    expect(defaultValueModel(AssetCategory.FIXED_DEPOSIT)).toBe(ValueModel.FIXED_INCOME);
  });

  it('prices every other category at market value', () => {
    for (const category of Object.values(AssetCategory)) {
      if (category === AssetCategory.FIXED_DEPOSIT) continue;
      expect(defaultValueModel(category)).toBe(ValueModel.MARKET_BASED);
    }
    expect(defaultValueModel('Something new')).toBe(ValueModel.MARKET_BASED);
  });
});
