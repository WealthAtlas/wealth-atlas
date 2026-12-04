# Wealth: assets, investments, SIPs, goals, target allocation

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

Value scripts (`script` field) are user JavaScript run by `src/platform/ScriptExecutor.ts`:
`new Function` + `with(sandbox)` in the page, with `fetch` exposed — **not** a security
sandbox, it is the user's own code. Must export `getValue(): Promise<number>`; results cached 5
min in memory. Templates live in `ScriptTemplate.ts`. `needsScriptExecution` = market-based, has
a script, and value missing or older than a day. `AssetService.updateValue` explains why the
script runs outside `withoutScheduling` and only the write runs inside it.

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

## Target allocation

`AllocationDrift.ts` is the piece that *does* size a decision — actual share against intended share,
with a tolerance band. The dashboard drift card is built from it.

The policy itself is `ISettings.targetAllocation` (`ICategoryTarget[]`, schema v8), a field on the
settings singleton rather than a table: the shares only mean anything as a set, so they are read and
written whole, and living in `settings` means they travel through sync and backup while `db.settings`
was already in the `AutoSyncService` hook list. `Goal.allocations` is emphatically not this — it is
asset-to-goal earmarking ("40% of this fund is for the house"), a different question from "what share
of my portfolio should be equity".

Three rules hold. **No default is shipped**: a plausible 60/40 would be read as advice the app cannot
give, then measured against and acted on. **Empty is a real state**, distinct from being on target: no policy means the user has expressed none. And **a 0% target is meaningful** and survives every round trip — it records a
deliberate decision to hold none of something, which is why `normaliseTargetAllocation` tests for
`undefined` rather than falsiness.

`validateTargetAllocation` rejects the whole set, not each row: over 100% is unholdable and would
make every drift figure wrong, while under 100% is allowed and reported as `untargeted` — a policy
covering part of the portfolio is a choice, not an error.

## Module

One flat folder: entities, `EntityValidators.ts` (every wealth validator), repositories, services,
`ScriptTemplate.ts`/`ScriptAttemptLog.ts` (value scripts), `assetValueEvents.ts`, the screen
containers (`AssetsContainer`, `AssetDetailContainer`, `GoalsContainer`) and one container per form
dialog; every other component is presentational. `index.ts` is the public API. Imports no other
feature; the journal imports this one (one-way). Test: `pnpm vitest run src/features/wealth`.
