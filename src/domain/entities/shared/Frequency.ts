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
