# Wealth: assets, investments, SIPs, goals, target allocation

Entities are immutable-ish classes built from a stored `I*` row plus the child rows a service
loaded for it (`Asset` gets `investments` + `sips`, `Loan` gets `payments` + `emis`, `Goal` gets
`assetAllocations` each carrying its `Asset`). Every figure is a method computed on read. The
constructors truncate calendar dates with `utcDay`; `*UpdatedAt`/`createdAt` stay instants.

## Units — easy to get wrong

- `Asset.interestRate` and every IRR (`IRRCalculator`, `getIRR()`): **percent** (`7.5` = 7.5%).
- Two IRRs: `getIRR()` in the asset's own currency (back-projection, goals) and `getPrimaryIRR()`
  in the primary currency (shown, sorted, sent over the bridge). Cost methods take an optional
  converter: with it each transaction converts at its year's rate (`getPrimaryFigures`). Average
  cost and price per unit stay in the own currency, so they compare with the price.
- `Goal.inflationRate`: a **fraction** (`0.06`); `GoalFormDialog` converts at the edge.
- `Allocation.allocationPercentage`: percent of that asset's value.
- `Investment.totalAmount`, `quantity`: never negative; the direction is `type`. A zero
  `totalAmount` is a BUY with units > 0 (split, bonus): it adds units and nothing to IRR or invested.
  Date it on the ex-date: a per-unit script price older than it is scaled by the ratio
  (`splitFactor`), so a later date would scale a post-split price again. Forms may take a price per
  unit to fill in a manual or year-end value; only the total is stored.
- `RECEIVED` (gift, inheritance) is money in at its value that day: it counts for IRR, value, the
  timeline and portfolio XIRR, but never as Invested; gain is measured from invested + received.
- `DIVIDEND` is cash paid out, gross (the tax bracket is unknown), with no units. It never touches units, cost or value:
  `getSignedAmount()` is 0 and only return code reads `getCashFlow()`. It counts in the holding's
  Gain, Return % and IRR and the portfolio XIRR, not in the portfolio Gain total (spent, like a
  sale's realised gain) nor in `getGrowthRate()` (back-projection and goals). A reinvested one is a dividend
  plus a BUY.
- Invested (and received) is the cost of what is **still held**: with units recorded, a sell
  removes the average cost of the units sold and `getRealisedGain` keeps the rest; without units,
  buys − sells floored at 0. Gain and Return % are unrealised, on what is held.

## Assets — three value models (`ValueModel`)

`Asset.getStatus(on)` is Active, Matured (fixed-income or maturity-based past `maturityDate`) or
Closed (market-priced, every recorded unit sold, or sold with a 0 value): computed, never stored.

`assetClass` is what allocation and the optional assets-list grouping use (the list is ungrouped by
default): one of the classes the user manages in Settings, required, and `Other` on a row with none. It does **not** pick the model. An old row may
still hold a retired `category`; nothing reads it. `excludeFromAllocation` (land, jewellery) keeps a holding out
of drift and the dashboard allocation chart, never out of net worth. `account` (free text, trimmed
on read) is an optional grouping of the assets list; the form suggests the spellings already in use.

- **MARKET_BASED** — the newer of `manualValue` and `scriptValue`. A script value is a _per-unit_
  price × `getCurrentHoldings()` when the asset records quantities, else a whole-position value;
  `undefined` holdings (never recorded) tells the two apart, `0` means sold everything.
  `getValueOn` from the valuation date to today is the recorded value as it stands: a per-unit
  script price × units held on that date, otherwise the recorded value + money added since, **never
  grown**. Before the valuation date, and for future dates (goal projections), it fits an IRR to
  the transactions up to the valuation and grows the cash flows to the asked date. No
  transactions → the recorded value; a date before the first → `0`.
- **Year-end values** (`yearEndValues`, market and maturity models) — one stored worth per closed
  year, own currency, entered by hand or by Claude, never fetched. With any stored, a past date
  between two real values (year-ends, the manual and script values at their dates, a maturity
  payout) is `segmentValue` (Modified Dietz, `src/shared/ModifiedDietz.ts`), exact at both; past the
  last one, and with none stored, the model's own rule. The latest stored year-end is the latest
  value when it is newer than the manual (and script) value, so it drives the IRR and the stale
  badge too; a matured policy still reads its payout. `getMissingYearEnds` lists the gaps, from the
  first transaction's year to the year before it closed or matured.
- **FIXED_INCOME** — cash flows compounded at `interestRate`, growth capped at `maturityDate`; money
  added after maturity counts at face value.
- **MATURITY_BASED** — the IRR implied by `maturityAmount` on `maturityDate`, same cap. An optional
  `manualValue` is the surrender value: from its date to today it is the value, plus premiums since.

Value scripts are the user's own JavaScript, run by `src/platform/ScriptExecutor.ts`: in a locked Node through the runner where this
browser has its access key, else by `new Function` in the page (**not** a security sandbox). One exports `getValue(): Promise<number>`;
results are cached 5 min. `needsScriptExecution`: market-based, has a script, value missing or a day
old. `AssetService.updateValue` runs the script outside `withoutScheduling` and only the write inside.

**Ask Claude** (`HoldingCheck.ts`): one question on an active, market-priced asset with an ISIN, its answer kept
as the insight `check`. It sends name, ISIN and class, never amounts. Design: `docs/insights.md`.

**Review with Claude** (`ReviewDraft.ts`, then `ReviewCheck.ts`): a verdict on every asset and where new money goes. Claude sorts and looks up, code
works out every amount and verdict. Rules: `docs/insights.md`.

## Goals

Progress is in the **goal's currency**: each allocation adds `asset value × allocationPercentage / 100`,
converted at today's rate; `projectedValue` (valued on `maturityDate`) also grows by each funding
currency's drift into the goal's (`CurrencyConverter.drift`, listed in `drifts` and shown on the
card), and is compared to `getInflationAdjustedTarget()`. Totals across goals are in the primary
currency at today's rate. `computeGoalProgress` is the one place goal maths happens;
the form previews through it. `monthlyNeeded` closes the shortfall at `assumedReturn`: the allocated
assets' own IRR compounded with their drift, weighted by allocated value and floored at 0, always shown beside the figure. A
market-priced asset under a year old at its valuation date (`Asset.getReturnSince`) counts at 0, never
at its IRR: that IRR is a plain return, not a yearly rate.

Goals may share an asset past 100% in all (Plan A and Plan B lean on one fund); only each share is
held to (0, 100]. `sharesByAsset` tells the form and the card which other goals use an asset, and they
warn above 100%. Each goal still counts its full share; the portfolio "Allocated today" total counts
each asset once, capped at 100%.

**Ask Claude** (`GoalCheck.ts`): a usual price rise for what the goal pays for, compared by code with `inflationRate`. Never sends amounts
or that rate.

## Target allocation

`ISettings.targetAllocation` is the list of asset classes, each with its target if it has one: one
list, so the two cannot disagree. Read it through `assetClassesOf` (an unedited, empty list reads as
the built-in names, with no targets) and write it through `AllocationPolicyService.saveAssetClasses`.
`validateAssetClasses` holds every rule: no duplicates, at most 100% in all (less is allowed and
reported as `untargeted`), and no class missing that an asset still uses. There is no rename: add the
new class, move the assets, remove the old one.

`AllocationDrift.ts` compares each class's actual share with its target, over the holdings not marked
`excludeFromAllocation`, inside a tolerance band; the dashboard drift card is built from it. **No
default target is shipped** (a 60/40 would read as advice), and **a 0% target is meaningful**, so test
for `undefined`, not falsiness. `Goal.allocations` is a different thing (earmarking part of an asset
for a goal).

## Module

One flat folder: entities, `EntityValidators.ts` (every wealth validator), repositories, services,
`InvestmentTimeline.ts` and `InvestmentCharts.tsx` (the two history charts, shared by the asset page and
the dashboard: the dashboard shows twelve months of investment, an asset all of them),
`ScriptTemplate.ts` (value scripts; the failure throttle is in `platform/ScriptExecutor.ts`), `assetValueEvents.ts`, the screen
containers (`AssetsContainer`, `AssetDetailContainer`, `GoalsContainer`) and one container per form
dialog; every other component is presentational. `index.ts` is the public API. Imports no other
feature. Test: `pnpm vitest run src/features/wealth`.
