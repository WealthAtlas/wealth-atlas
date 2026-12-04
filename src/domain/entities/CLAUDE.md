# Domain entities: the financial model

Loaded when working in this directory. Project-wide rules (UTC calendar days, no stored
calculations, expenses never converted) are in the root `CLAUDE.md`.

Entities are immutable-ish classes built from a stored `I*` row plus the child rows a service
loaded for it (`Asset` gets `investments` + `sips`, `Loan` gets `payments` + `emis`, `Goal` gets
`assetAllocations` each carrying its `Asset`). Every figure is a method computed on read. The
constructors truncate calendar dates with `utcDay`; `*UpdatedAt`/`createdAt` stay instants.

## Units — easy to get wrong

| Field                                                                    | Unit                                                                          |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| `Asset.interestRate`, every IRR returned by `IRRCalculator` / `getIRR()` | **percent** (`7.5` = 7.5%)                                                    |
| `Goal.inflationRate`                                                     | **fraction** (`0.06`); `GoalFormDialog` multiplies/divides by 100 at the edge |
| `Allocation.allocationPercentage`                                        | percent of that asset's value                                                 |
| `Investment.totalAmount`, `quantity`                                     | always positive; direction is `type` (BUY/SELL)                               |

## Assets — three value models (`ValueModel`)

`category` is a free string (`AssetCategory` lists the suggestions) and does **not** pick the model.

- **MARKET_BASED** — value comes from the newer of `manualValue` and `scriptValue`
  (`getMarketValue`). A script value is a _per-unit_ price multiplied by `getCurrentHoldings()`
  when the asset records quantities, or a whole-position value when it does not — `undefined`
  holdings (no quantity ever recorded) is how the two are told apart, and `0` means "sold
  everything". Historical values (`getValueOn`) are interpolated by fitting an IRR to the
  transactions up to the date the value was measured, then growing the cash flows to the asked
  date. Two edge cases are deliberate: no transactions at all → the recorded value as-is; asked
  for a date before the first transaction → `0`.
- **FIXED_INCOME** — cash flows compounded at `interestRate`, growth capped at `maturityDate`;
  money added after maturity counts at face value.
- **MATURITY_BASED** — IRR implied by `maturityAmount` on `maturityDate`, same maturity cap.

Value scripts (`script` field) are user JavaScript run by `src/domain/utils/ScriptExecutor.ts`:
`new Function` + `with(sandbox)` in the page, with `fetch` exposed — **not** a security
sandbox, it is the user's own code. Must export `getValue(): Promise<number>`; results cached 5
min in memory. Templates live in `ScriptTemplate.ts`. `needsScriptExecution` = market-based, has
a script, and value missing or older than a day. `AssetService.updateValue` explains why the
script runs outside `withoutScheduling` and only the write runs inside it.

## IRRCalculator (`shared/IRRCalculator.ts`)

Singleton. Not Newton-Raphson: a damped fixed-point search on the relative error with a stepped
scale (20/10/5/2), 1000 iterations, 0.01% precision, result clamped to ±100 and `0` on
NaN/∞/no-data. `calculateFutureValueOnIRR` treats any cash flow less than a year from the target
date as exactly one year (`years` in (0,1) → exponent 1). Changing that shifts every historical
value and IRR in the app, so treat it as behaviour, not a typo to tidy.

## Schedules (`shared/AbstractSchedule.ts`) — SIP and EMI

`SIP` (→ BUY `Investment`) and `EMI` (→ `Payment`) extend `AbstractSchedule<T>`, which owns
`startDate`, optional inclusive `endDate`, `frequency` and `lastGeneratedDate`. On startup
`AssetService.createSIPInvestments` / `LoanService.createEMIPayments` materialise every occurrence
up to today through `utils/ScheduleProcessor.processSchedules`: rows + the `lastGeneratedDate`
stamp in **one transaction per schedule**, otherwise a crash regenerates duplicates. Generated rows
carry `sipId`/`emiId`, which is how editing or deleting a schedule cascades to its rows.
`getPendingOccurrences(till)` yields the not-yet-generated ones (used for projections with
`includeFuture`). Stepping and the 31st-of-month anchoring rules are in the root `CLAUDE.md`.

## Loans

- Cost is measured against the **whole schedule** (`getScheduledPayments`: every EMI occurrence
  start→end plus manual payments with no `emiId`), not against generated `Payment` rows — so the
  figures do not drift as instalments materialise.
- `getTotalAmount()` is floored at `principalAmount`, so a loan with no EMIs yet is not "paid".
- `getIRR()` is the negated IRR of the repayments against the principal; `0` until the schedule
  repays the principal. `getOverallInterestRate()` is total interest / principal, not annualised.
- Overdue = occurrences dated before today that no payment row exists for.
- **Two "outstanding" figures, not interchangeable.** `getOutstandingPrincipal()` is what is owed
  today — principal grown at the schedule's own rate, minus each payment made — and is what net
  worth, loan totals and the assistant subtract. `getOutstandingAmount()` (scheduled total − paid)
  still includes interest not yet charged; show it as "remaining repayments", never subtract it
  from wealth. The principal's rate is solved so that walking the EMI schedule ends at exactly 0
  (`getScheduleRate`, bisection) rather than taken from `getIRR()`, whose under-a-year rule would
  leave a balance at the end of a schedule; manual payments are excluded from the rate, so a
  prepayment lowers the balance instead of reading as a cheaper loan.
- `getAmortisation()` walks the same EMI schedule at the same rate, so its rows split each
  instalment the way `getOutstandingPrincipal` would and its last balance is 0. It lists the
  lender's schedule, not what was paid: manual prepayments are not rows, and after one the real
  balance runs below the table's. With no rate every instalment is all principal.

## Goals

Progress (`GoalService`) is in the **base currency**: each allocation contributes
`asset value × allocationPercentage / 100`, converted. `projectedValue` (allocations valued on
`maturityDate`) is compared to `getInflationAdjustedTarget()`; `currentValue` (today) feeds the
summary totals. Both are kept on purpose.

`computeGoalProgress` is the one place goal maths happens — the goal form builds a preview `Goal`
from its draft and calls it rather than keeping a copy. `status` (`goalStatus`): achieved once
today's value covers the inflated target, on track when the projection does, otherwise short, or
past due after the date. `monthlyNeeded` closes the shortfall at `assumedReturn`, the allocated
assets' own IRR weighted by allocated value and floored at 0 — not a house rate (the form used to
assume 12%), and always shown beside the figure it produced.

## Currency (`shared/`)

`CurrencyConverter` is pure and date-agnostic: one rate per currency (units of base per unit),
applied to every amount regardless of when it happened, so ratios survive conversion. An
**unknown rate converts to 0**, never 1:1, and aggregates report the offenders as
`unratedCurrencies`. Rates and the currency list are one JSON document (`CurrencyConfig`), stored
in `settings`. Expenses never go through it (root `CLAUDE.md`).
