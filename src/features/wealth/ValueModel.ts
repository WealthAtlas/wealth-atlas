import { AssetCategory } from '@/shared/AssetCategory';

export enum ValueModel {
  MARKET_BASED = 'MARKET_BASED', // Stocks, Mutual Funds, REITs - current market value
  FIXED_INCOME = 'FIXED_INCOME', // Fixed Deposits, Bonds - calculated from interest
  MATURITY_BASED = 'MATURITY_BASED', // Insurance Policies, Endowment Plans - fixed maturity amount
}

export const VALUE_MODEL_LABELS: Record<ValueModel, string> = {
  [ValueModel.MARKET_BASED]: 'Market value',
  [ValueModel.FIXED_INCOME]: 'Fixed income',
  [ValueModel.MATURITY_BASED]: 'Maturity amount',
};

/**
 * The model a new asset of this category starts with. No category is a policy or endowment
 * today, so nothing defaults to MATURITY_BASED.
 */
export function defaultValueModel(category: string): ValueModel {
  return category === AssetCategory.FIXED_DEPOSIT
    ? ValueModel.FIXED_INCOME
    : ValueModel.MARKET_BASED;
}
