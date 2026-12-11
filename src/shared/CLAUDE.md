# Shared kernel

Pure code every feature uses; it imports nothing else in `src/` (lint-enforced).

## Dates (`DateUtils.ts`)

A date the user enters is a calendar day stored as UTC midnight; `platform/tables.ts` lists the
columns. This file is the only place the arithmetic happens: `utcDay`/`parseUtcDay` produce one,
`addUtcDays`/`addUtcMonths`/`addUtcYears`/`utcMonthStart` step one, and `UIUtils.formatDate`
renders one with `timeZone: 'UTC'`. Lint bans `get/set{Month,Date,FullYear,Day}`, `new Date(y, m, …)`
and `toLocaleDateString` without `timeZone` everywhere else: each works in the browser's zone, so it
drifts the day differently on each device and invisibly at or ahead of UTC (a monthly SIP walked
1 Jan → 3 Mar → 2 Apr in New York; in IST `new Date(y, m)` serialised into the previous month).
Machine timestamps (`*UpdatedAt`, `createdAt`, `reviewedAt`) are instants and keep their time.

A schedule's `endDate` is **inclusive**, so a schedule starting and ending on one day yields its one
instalment. A month step anchors to the `startDate` day-of-month: a SIP on the 31st pays 31 Jan →
29 Feb → 31 Mar. Clamping against the previous occurrence would lose the 31st for good; overflowing
(the old `setMonth`) walks it forward. `DateUtils.test.ts` pins the arithmetic and
`SIP.test.ts`/`EMI.test.ts` the boundary. Run the suite under several `TZ` values: a test built
with local-time constructors passes either way.

## IRRCalculator

Singleton. Bisection on the future-value gap between −99.99% and a rate that overshoots (×10 up to
10⁷%), to 1e-9; no clamp. It returns the bracket end whose growth reaches the value, so re-growing
the flows never lands a fraction short. `0` on no data or when no rate fits (logged).
Growth is for the actual length of time. The exception is `wholeFirstYear` (a flow under a year
from the target date counts as exactly one year), so a market holding under a year old reports its
plain return instead of an annualised one. `calculateIRR` turns it on by itself for such a holding;
contractual rates (fixed income, maturity) never use it.

## Schedules (`AbstractSchedule.ts`) — SIP and EMI

`SIP` (→ BUY `Investment`) and `EMI` (→ `Payment`) extend `AbstractSchedule<T>`, which owns
`startDate`, optional inclusive `endDate`, `frequency` and `lastGeneratedDate`. On startup
`AssetService.createSIPInvestments` / `LoanService.createEMIPayments` materialise every occurrence
up to today through `platform/ScheduleProcessor.processSchedules`: rows + the `lastGeneratedDate`
stamp in **one transaction per schedule**, otherwise a crash regenerates duplicates. Generated rows
carry `sipId`/`emiId`, which is how deleting a schedule cascades to its rows. Editing never
touches them: `planScheduleEdit` applies new terms from the next instalment, as a second schedule.
A form save runs the conversion at once.
`getPendingOccurrences(till)` yields the not-yet-generated ones (used for projections with
`includeFuture`). Stepping rules are under Dates above.
`validateSchedule` is the check both share.

## Currency

`CurrencyConverter` is pure. Rates are units of the rate currency per unit; figures come out in the
primary currency. `toBase(amount, currency, date?)`: a date converts at its UTC year's average
(`byYear`), no date at today's rate; a missing year is interpolated (`YearlyRate.rateForYear`,
today's rate being the current year's point). What was paid takes its date, what is held does
not (`docs/yearly-currency-rates.md`). An **unknown rate converts to 0**, never 1:1, and
aggregates report the offenders as `unratedCurrencies`. Rates and the currency list are one JSON
document (`CurrencyConfig`), stored in `currencyRates` and `settings`. Expenses never go through it (`src/features/expense/CLAUDE.md`).
