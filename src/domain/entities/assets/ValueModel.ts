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
