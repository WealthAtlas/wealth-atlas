import { Currency } from '@/shared/Currency';
import { CurrencyDrift } from '@/shared/CurrencyConverter';

/** What the goal form holds while it is being edited, as the inputs hold it. */
export interface GoalDraft {
  name: string;
  targetAmount: number;
  /** A UTC calendar day; undefined until picked. */
  maturityDate: Date | undefined;
  /** Percent, not a fraction. */
  inflationRate: number;
  currency: Currency;
  allocations: { assetId: number; percentage: number }[];
}

/** Derived from the draft on every render. */
export interface GoalMetrics {
  totalAllocatedValue: number;
  inflatedTargetAmount: number;
  progressPercentage: number;
  yearsToGoal: number;
  monthlyRequiredSIP: number;
  /** Percent a year `monthlyRequiredSIP` assumes: the allocated assets' own return. */
  assumedReturn: number;
  /** How each funding currency has moved against the goal's; the projection assumes it goes on. */
  drifts: CurrencyDrift[];
  /** Currencies with no rate towards the goal's, whose assets count as 0 above. */
  unratedCurrencies: Currency[];
}
