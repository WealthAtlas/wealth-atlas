export enum Frequency {
  DAILY = 'DAILY',
  BIWEEKLY = 'BIWEEKLY',
  WEEKLY = 'WEEKLY',
  MONTHLY = 'MONTHLY',
  QUARTERLY = 'QUARTERLY',
  SEMI_ANNUALLY = 'SEMI_ANNUALLY',
  ANNUALLY = 'ANNUALLY',
}

const FREQUENCY_LABELS: Record<Frequency, string> = {
  [Frequency.DAILY]: 'Daily',
  [Frequency.WEEKLY]: 'Weekly',
  [Frequency.BIWEEKLY]: 'Bi-weekly',
  [Frequency.MONTHLY]: 'Monthly',
  [Frequency.QUARTERLY]: 'Quarterly',
  [Frequency.SEMI_ANNUALLY]: 'Semi-annually',
  [Frequency.ANNUALLY]: 'Annually',
};

export function formatFrequency(frequency: Frequency): string {
  return FREQUENCY_LABELS[frequency] ?? frequency;
}

const FREQUENCY_PERIODS: Record<Frequency, string> = {
  [Frequency.DAILY]: 'per day',
  [Frequency.WEEKLY]: 'per week',
  [Frequency.BIWEEKLY]: 'every 2 weeks',
  [Frequency.MONTHLY]: 'per month',
  [Frequency.QUARTERLY]: 'per quarter',
  [Frequency.SEMI_ANNUALLY]: 'every 6 months',
  [Frequency.ANNUALLY]: 'per year',
};

/** Reads after an amount. Empty while a form has no frequency selected. */
export function formatFrequencyPeriod(frequency: Frequency): string {
  return FREQUENCY_PERIODS[frequency] ?? '';
}
