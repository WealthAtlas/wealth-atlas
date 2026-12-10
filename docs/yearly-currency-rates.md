# Primary currency and yearly exchange rates

Decided 2026-12-10. Generic by design: nothing assumes a country, a currency or a rate provider;
INR and GBP below are examples only. Replaces the rule "no historical exchange rates; only value is converted, at
today's rate" (`docs/asset-domain-review.md`, `CurrencyConverter`).

## The rule

What you paid converts at the rate of the year you paid it. What you hold now converts at today's
rate. Profit, IRR and spending in the primary currency therefore include currency movement.

| Figure | Rate |
|---|---|
| Value now, allocation, loan outstanding, goal targets today | today's |
| Invested, received, realised, sell proceeds, monthly invested bars | year of the transaction |
| Timeline point on a past date | year of that date (value is the own-currency back-projection) |
| Loan paid and interest | year of the payment |
| Expenses | year of the expense |
| Goal projection | today's rate moved by the currency drift (see Goals) |

The current year has no stored rate: it is today's live rate. On 1 January the year just closed
switches to its stored average, so that year's figures move slightly once.

## Primary currency (display)

- New synced setting `displayCurrency`, labelled "Primary currency". Changing it changes what is
  shown, nothing stored.
- `baseCurrency` becomes the rate currency: every rate, live or yearly, is stored as units of it
  per unit of the keyed currency. The converter converts through it to the display currency on
  read (`convert` already handles cross rates).
- The rate currency follows the primary currency while no rate is stored, so a new user who picks
  EUR first has EUR rates. Once a rate exists it is fixed, and the primary currency changes only
  the display. No extra picker; the JSON editor names it ("units of EUR per one unit").
- `setBaseCurrency`'s "clear every rate" path goes. A fresh install still defaults to
  `DEFAULT_BASE_CURRENCY`; the user changes it in Settings before entering rates.

## Yearly rates

**Storage.** `byYear: Record<string, number>` on each `currencyRates` row (one row per currency,
edited in Settings → Currency JSON, synced). A year's rate is that year's average of daily rates.
Persisted row shape change: bump the three versions (`src/platform/CLAUDE.md`).

**Window.** The last 10 closed years, extended back to the earliest year any record uses that
currency. 10 numbers per currency.

**Sources.** The app fetches nothing: the map is data, written two ways.
1. Manual: the currency JSON, `"GBP": { "rate": 112, "byYear": { "2023": 102.68 } }`.
2. Claude: a bridge kind `currencyRates` (read and set, like `targetAllocation`). Claude looks the
   rates up wherever it likes and writes them through preview/apply. `get_overview` lists the
   missing years so Claude can offer to fill them.

An in-app fetch (a `getYearlyRates` script with an ECB template) is left out: it needs
`ScriptExecutor` to return an object, a daily gate and a background write, all for about one
number per currency per year. Add it later if asking Claude each January gets tedious.

**For Claude, filling from the ECB** (checked 2026-12-10, goes in the `wealth-record` skill):
`https://api.frankfurter.dev/v1/2023-01-01..2023-12-31?base=GBP&symbols=INR` returns every working
day (256). It starts with the previous year's last working day (2022-12-30): drop it before
averaging. ECB-only (v1), so a year never shifts. The ECB covers about 30 currencies; for any
other, Claude uses another source and says which. 2023 GBP→INR: average 102.68, 31 Dec 105.75.

**Missing year.** One rule, computed on read, never stored: interpolate linearly between the known
points, flat beyond the first and last. Today's live rate is the current year's point, so a
currency with no yearly data uses today's rate, as now. No rate at all: 0 and listed in
`unratedCurrencies`, as today.

Figures carry no "estimated" flag. Settings → Currency lists, per currency, the years in the window
with no stored rate. The dashboard (and `get_overview`'s `rateGaps`) warns about the two gaps that
move today's figures, for currencies in use that have some rate: last closed year's average, and
today's rate (without it the latest stored year stands in).

## Converter

`toBase(amount, currency, date?)`: no date means today's rate; a date uses its UTC year's rate by
the rules above. Pure and synchronous, built by `CurrencyService` from the stored rows. A year
lookup uses `getUTCFullYear` (dates are UTC calendar days).

## Assets

- `heldCost` takes the converter and converts each transaction at its date before accumulating.
  The share a sell removes is a ratio of units, so the walk is unchanged. Invested, received,
  realised and profit come out in the primary currency. Average cost and price per unit stay in
  the own currency, so they compare with the price (`Asset.getPrimaryFigures`). The amount-only path
  (no units) converts each signed amount the same way.
- Two IRRs:
  - own currency: unchanged, used by `getValueOn` (back-projection) and goal projections;
  - primary currency: one formula for every value model, the IRR of the cash flows at their
    year's rate against today's value (`getValue`, which already embodies each model) at today's
    rate. An asset already in the primary currency returns its own IRR, so INR figures do not
    move. Shown in the table and detail page, used for sorting, sent over the bridge.

## Goals

Figures on a goal card are in the goal's currency. Totals across goals are in the primary currency
at today's rate.

- Each funding asset grows at its own-currency IRR to the maturity date (`getValueOn`, unchanged).
- It converts to the goal currency at today's rate × (1 + drift)^years.
- Drift: (last / first)^(1 / years) − 1 over the oldest and newest stored years in the 10-year
  window, through the rate currency for two foreign currencies. 0 when they match or fewer than
  two years are stored.
- Assumed return per asset: (1 + IRR) × (1 + drift) − 1, so monthly saving needed matches the
  projection. The drift is shown beside it, e.g. "GBP→INR +2.9%/yr (2015–2024 averages)".

## Loans

Outstanding at today's rate; paid and interest at their payment's year. A loan's IRR stays in its
own currency (it is the loan's interest rate).

## Expenses

One combined figure in the primary currency, each expense at its year's rate. The per-currency
picker goes. Lift the lint ban on the converter in `src/features/expense` and rewrite
`src/features/expense/CLAUDE.md`. An expense in a currency with no rate shows a warning.

## Bridge

Figures in the primary currency, both IRRs per asset, and the `currencyRates` kind above.

## Steps (each ships alone)

1. Display currency.
2. Yearly rates: storage, JSON editor, the missing-year rule, the missing-years list,
   `toBase(…, date)`, bridge kind, skill note.
3. Assets and dashboard: `heldCost`, primary-currency IRR, call sites, monthly bars, timeline.
4. Goals: goal-currency card, drift.
5. Loans: paid and interest by year.
6. Expenses: combined total, lint, docs.

Then `docs/asset-domain-review.md`, the converter's comments and the `wealth-*` skills.

**Tests (domain only):** year lookup and the interpolation (gap, before first, after last, no
data); buy in 2020, partial sell in 2023, in a non-rate currency; primary-currency IRR against
hand-worked numbers and equal to the own IRR for an asset in the primary currency; a primary
currency different from the rate currency; the rate currency following the primary until a rate
exists; drift; 31 Dec / 1 Jan dates in all four test time
zones.

## Out of scope

Year-end value per asset for a real timeline: issue #54.

Locale formatting (dates, non-INR money, the INR fallback): issue #55.

## Status and how to resume

- Step 1 (primary currency): e9be947. The converter takes `(rateCurrency, rates, primaryCurrency,
  byYear)`; `getBaseCurrency()`/`toBase()` mean the primary currency, `getRateCurrency()` the rate
  currency.
- Step 2 (yearly rates): `byYear` on `currencyRates` (versions 21 / 25 / 9.0.0), the JSON editor,
  `YearlyRate.rateForYear` and `missingYears`, `toBase(…, date)`, Settings' missing-years list, the
  dashboard's rate-gaps warning, the `currencyRates` bridge kind and the skill note. First-use years
  come from `DashboardService.getFirstUseYears` (platform does not read feature tables). No call
  site passes a date yet.
- Step 3 (assets and dashboard): `Asset` cost methods take an optional converter,
  `getPrimaryIRR`, `getPrimaryFigures`; the asset list (invested, gain, IRR in the primary
  currency), the detail page (both IRRs, value in both currencies), dashboard totals, portfolio
  IRR, monthly bars and timeline at year rates; the bridge's `primary` object per asset.
- Step 4 (goals): `CurrencyConverter.drift` and target-currency `hasRate`/`getUnratedCurrencies`;
  `computeGoalProgress` in the goal's currency with `drifts`; drift shown on the card and the
  form's review step (`describeDrift`).
- Step 5 (loans): `Loan.getPaidAmount`/`getInterestAmount` take an optional converter; the loans
  page totals use them. Per-loan rows and the detail page stay in the loan's own currency.
- Step 6 (expenses): `MonthlyExpense` and `computeExpenseBreakdown` take the converter and give
  one total in the primary currency with `unratedCurrencies`; the currency picker, per-currency
  rows and the expense lint ban are gone. The dashboard's `spendingThisMonth` is one figure or
  undefined.
- All six steps are done. Later: #54 (year-end value per asset), #55 (locale formatting).
- Known, accepted: unsaved JSON edits saved after Claude fills years over the bridge overwrite
  those years (as with rates and a sync pull mid-edit).
- Unchecked: frankfurter v2's ECB-only filter; the bridge (`mcp/`) formatting of IRR fields.
