export enum ExpenseCategory {
  GROCERIES = 'Groceries',
  DINING_OUT = 'Dining Out',
  TRANSPORT = 'Transport',
  UTILITIES = 'Utilities',
  TAX = 'Tax', //Not income tax
  INTERNET = 'Internet',
  RENT = 'Rent',
  HOME_MAINTENANCE = 'Home Maintenance',
  INSURANCE = 'Insurance',
  HEALTH = 'Health',
  EDUCATION = 'Education',
  PERSONAL_CARE = 'Personal Care',
  ENTERTAINMENT = 'Entertainment',
  TRAVEL = 'Travel & Vacation',
  GIFTS = 'Gifts & Donations',
  PETS = 'Pets',
  SHOPPING = 'Shopping',
  SUBSCRIPTIONS = 'Subscriptions',
  OTHER = 'Other',
}

/** Rows written by an earlier picker hold the enum key (`GROCERIES`) instead of the label. */
export function normaliseExpenseCategory(category: string): string {
  return Object.entries(ExpenseCategory).find(([key]) => key === category)?.[1] ?? category;
}
