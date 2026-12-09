/**
 * What an asset is exposed to, for target allocation: a closed list, unlike the free-text
 * `category` label (Index Fund, ISA, Pension…), which mixes vehicle, product and wrapper.
 */
export enum AssetClass {
  EQUITY = 'Equity',
  DEBT = 'Debt',
  CASH = 'Cash',
  REAL_ESTATE = 'Real Estate',
  GOLD = 'Gold',
  CRYPTO = 'Crypto',
  OTHER = 'Other',
}

/** The class each old built-in category held; anything else maps to itself or to nothing. */
export const LEGACY_CATEGORY_CLASS: Record<string, AssetClass> = {
  'Index Fund': AssetClass.EQUITY,
  'Mutual Funds': AssetClass.EQUITY,
  Stock: AssetClass.EQUITY,
  'Fixed Deposit': AssetClass.DEBT,
  Cryptocurrency: AssetClass.CRYPTO,
  Pension: AssetClass.OTHER,
};

export function isAssetClass(value: unknown): value is AssetClass {
  return Object.values(AssetClass).includes(value as AssetClass);
}

/** The class an asset saved before classes existed is read as; a wrapper or unknown label is Other. */
export function assetClassForCategory(category: string): AssetClass {
  return LEGACY_CATEGORY_CLASS[category] ?? (isAssetClass(category) ? category : AssetClass.OTHER);
}
