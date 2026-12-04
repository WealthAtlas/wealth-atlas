# Future plans

Backlog left after the redesign and refactor (Phases 0–5, `redesign` branch, Dec 2026). Each item
says what it is, why it matters and what it touches, so it can be triaged and picked up in a fresh
session. Read the root `CLAUDE.md` and the subsystem `CLAUDE.md` it points to before starting any of
them. Nothing here is decided: settle the "Decide first" line before building.

The full original roadmap, with the phases already done, is the plan file
`~/.claude-personal/plans/we-need-to-refactor-cached-cray-of-2ea2ec24-d2cb-4916-aee6-96542b37111a.md`.

## Next: decision journal redesign

Claude Code now reads the journal as its memory (`mcp/`, `.claude/skills/`). Decisions need a way to
expire or be superseded, so a stale one stops steering advice.

## Features (Phase 6), ranked by value

### 1. Net-worth history

A monthly snapshot of net worth, assets and outstanding principal, so the dashboard shows real history
instead of the timeline's back-projection from today's return rate (`computeTimelineData` explains
why that curve is smooth and never dips).

- **Decide first:** this stores a computed figure, which the root `CLAUDE.md` forbids ("Every
  figure is computed on read"). A snapshot is a recorded fact about a past day, not a cache, but
  the rule needs an explicit amendment. Also decide what "monthly" means (first open of a month?
  month end, backfilled on next open?) and whether to snapshot in the base currency or per currency
  (the base currency can change; a stored base-currency figure would then mean something else).
- **Touches:** a new table (one entry in `src/platform/tables.ts`), plus the Dexie `version()`,
  `SNAPSHOT_VERSION` and `BACKUP_VERSION` bumps. The write must run inside `AutoSyncService.withoutScheduling` or
  it publishes on every startup (`src/platform/sync/CLAUDE.md`).

### 2. Expense budgets

A monthly limit per category, shown against what was spent.

- **Decide first:** per currency, never converted (`src/features/expense/CLAUDE.md`). So a budget is `{ category, currency, monthlyLimit }`, and a category spent in two
  currencies has two budgets.
- **Touches:** most likely a field on `ISettings` (budgets are read and written as a set, like
  `targetAllocation`), so the three version bumps; `SettingsRepository.patch` for the write; the
  Expenses page summary and month cards. Domain logic beside `computeExpenseBreakdown`, with tests.

### 3. Recurring expenses

Rent, subscriptions and the like, generated on startup the way SIPs and EMIs are.

- **Touches:** reuse `AbstractSchedule` and `ScheduleProcessor.processSchedules` (one transaction per
  schedule, `lastGeneratedDate` stamp, generated rows carry the schedule id so edits and deletes
  cascade). A new table (one `tables.ts` entry) and the three bumps. The conversion runs in `App`'s
  startup block inside `withoutScheduling`, after the sync pull (`src/app/CLAUDE.md`, startup order).
  The `endDate` is inclusive and month steps anchor to the start day (`src/shared/CLAUDE.md`).

### 4. Custom expense categories

The stored `category` is already free text; only the form's fixed list restricts it.

- **Touches:** `ExpenseFormDialog` (free-solo `Autocomplete` seeded with the existing categories plus
  the user's own), `validateExpense` in `src/features/expense/Expense.ts`. No schema change. Cheapest item here.

### 5. Loan prepayment what-if

On a loan's detail page: "pay X extra on date Y" shows the interest saved and the new payoff date.

- **Touches:** domain only, beside `Loan.getOutstandingPrincipal` and `getAmortisation` (same
  schedule rate, same balance walk; see `src/features/loan/CLAUDE.md`). Nothing stored. A
  new tab or panel on `LoanDetailPage`.

### 6. Smaller items

- PWA install prompt (`beforeinstallprompt`).
- Portfolio-wide XIRR in the dashboard hero. Needs a tested domain function first: solve across every
  asset's cash flows in the base currency, with each asset's current value as the closing flow.

## Open question

- **Cap on a goal's assumed return.** `GoalService` uses the allocated assets' own IRR, weighted by
  allocated value and floored at 0, for "save X a month". A young holding with a hot first year can
  make that figure unrealistically small. Options: a cap (for example 12%), or the lower of the
  IRR and a user-set expectation.

## Refactors deferred

- `AssetFormDialog` is 551 lines. The plan was to split it into basics, valuation and script
  sections, move script-test state into its own container, move `validateScript` into
  its feature folder, and use `AmountField` for its raw number fields.
- `GoalService.checkAllocations` loads every full asset just for its name.
- `SettingsRepository.patch` has no test on the real database; only a stub in `state.test.ts`
  covers it.
- `computeDashboardMetrics` and `computeAssetPortfolioTotals` overlap. Left apart because they return
  different shapes; merge only if one of them changes anyway.

## Pending (was `TODO.md`, 3 Dec 2026)

Re-check each against the code before acting on it.

**Security.** Dependabot reported 80 alerts; only `react-router` reaches the browser bundle, none the
deployed Lambda.

- In `sync/`, replace `serverless` with the `osls` fork and drop the unused `serverless-offline`
  (about 30 critical/high). Changes the deploy tool: verify with a `dev` deploy.
- Upgrade `vitest` to 4 in root and `sync/` (dev only).
- Upgrade `react-router-dom` to 7 (ships in the app).
- `@mui/x-charts` is pinned at 8.27.4 because of a MUI 5 warning. MUI is on v7 now: try unpinning.

**Removed AI.** Revoke the DeepSeek API key (older cloud snapshots and device rows held it). Update
both devices together; an old build cannot read the compressed cloud copy.

**Bugs.**

- An EMI with no end date may not show its next payment (`NextPayment`, `LoanTableView.tsx`).
- A rolled-back write still marks the device as having unpushed changes: the sync hooks fire per
  operation, not on commit.
- Goal allocations orphaned before the `deleteAsset` fix are skipped on read but stay stored.
  Consider removing them on restore and sync import.
- Two tabs starting together could convert the same SIP/EMI instalment twice (from reading code).
- The goal allocation step values each row today, while its total and the review step use the
  target date.
- Review loans and net worth: a loan with no EMIs, or EMIs adding up to less than the principal,
  counts the unpaid principal as debt.

**Decide.**

- Interest-free or partly forgiven loans: repaying less than the principal leaves a balance. Is a
  way to close such a loan needed?
- Instalments dated up to today are assumed paid and turned into payments on startup. Keep?

## Not verified in a browser

Phases 2–5 were checked with type-check, lint, build and unit tests under four time zones, never in
a browser. Before merging `redesign`, walk every page on desktop and phone, in light and dark mode (also failed saves and deletes):
the sidebar and assistant panel, the asset and loan tables and detail pages, goal cards, expense
filters, the dashboard, the journal, import, and each Settings section (save, revert, and a sync pull
arriving while a field is being edited).
