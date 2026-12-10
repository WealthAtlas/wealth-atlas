# Expenses

Categorised spending (`/expenses`) with an essential/non-essential flag.

**Currency.** Spending is one total in the primary currency: each expense converts at the rate of
its own year (`converter.toBase(amount, currency, date)`), so a past month keeps the figure it had
then. `MonthlyExpense` and `computeExpenseBreakdown` take the converter; the charts, month cards,
page summary and dashboard all read through them. A currency with no rate counts as zero, so every
total carries `unratedCurrencies` and the page warns. A single expense still shows in the currency
it was paid in.

Month buckets key on UTC (`monthKey`, `utcMonthStart`): `new Date(y, m)` is local midnight and in
IST serialises into the previous month.

**Module.** One flat folder: entity + `validateExpense` (`Expense.ts`), categories, `MonthlyExpense`,
repository, service, `ExpensesContainer` (the screen) and `ExpenseFormContainer` (the dialog); every
other component is presentational. `index.ts` is the public API (router, dashboard, bridge,
`database.ts` types). Imports no other feature. Test: `pnpm vitest run src/features/expense`.
