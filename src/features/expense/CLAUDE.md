# Expenses

Categorised spending (`/expenses`) with an essential/non-essential flag.

**Expenses are never converted.** Currency conversion is for assets, loans and goals, where a
holding grows and both sides of a ratio move at the same rate. An expense is a settled outflow: it
does not grow, no ratio spans two of them, and restating last year's spend at today's rate invents
a figure the user never paid. So spending is reported once per currency it was paid in —
`MonthlyExpense` and `computeExpenseBreakdown` take a `Currency`; `ExpenseChartsView` puts both
charts behind one currency picker (hidden when there is only one). A missing rate therefore cannot
understate spending, so no expense figure carries `unratedCurrencies`. Lint enforces it: no file
here may import `CurrencyConverter` or read a `.converter` (`eslint.config.mjs`).

Month buckets key on UTC (`monthKey`, `utcMonthStart`): `new Date(y, m)` is local midnight and in
IST serialises into the previous month.

**Module.** One flat folder: entity + `validateExpense` (`Expense.ts`), categories, `MonthlyExpense`,
repository, service, `ExpensesContainer` (the screen) and `ExpenseFormContainer` (the dialog); every
other component is presentational. `index.ts` is the public API (router, dashboard, bridge,
`database.ts` types). Imports no other feature. Test: `pnpm vitest run src/features/expense`.
