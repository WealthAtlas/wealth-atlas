import { Currency } from '@/domain/entities/shared/Currency';

/** What the goal form holds while it is being edited, as the inputs hold it. */
export interface GoalDraft {
  name: string;
  targetAmount: number;
  /** `YYYY-MM-DD`, or empty. */
  maturityDate: string;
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
}
