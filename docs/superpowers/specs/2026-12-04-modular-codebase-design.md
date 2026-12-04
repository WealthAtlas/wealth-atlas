# Modular Wealth Atlas — design and phase tracker

> Status: approved 2026-12-04. Each session: do the next unticked phase, tick it, record numbers under "Progress log", commit.

## Context

**Why.** Claude sessions on this repo spend tokens and time finding things. Each feature is spread across the layer folders: Expense is 17 files in 7 dirs, Asset 16 files in 9. Rules live in ~1,500 lines of prose (8 `CLAUDE.md` files plus 640 lines in `.github/*.md`, partly stale). Adding a table means editing ~10 hand-kept lists, and those shared lists are where parallel agents would collide.

**Goal.** Make each feature a module that one session can load, change and test on its own, with rules enforced by lint and tests instead of prose.

**What the code already shows (validated 2026-12-04):**
- Independence holds: Expense imports nothing from Asset, Goal or Loan. Loan imports only its own EMI and Payment code. Goal imports Asset (8 imports). Dashboard reads all four. Journal is nearly standalone. Currency and Settings are a shared kernel.
- The pipeline is already fast: tests 2.8s (389 tests), type-check 2.6s, lint 4s. Speed is not the bottleneck.
  - Lint is red only because it lints `.remember/tmp/`.
  - CI (`deploy.yml`) runs `quality` but not the tests.
- "Domain" is not pure: 11 services import `@/data`. Accepted. Adding repository interfaces would add code and work against goal 1.

**Decisions made with the user:**
1. Feature folders, not horizontal layers.
2. Boundaries are enforced Java-module style, with a folder plus an `index.ts` public API plus ESLint. No pnpm packages: Claude's context loading (lazy per-directory `CLAUDE.md`, locality of files) is identical for folders and packages, and packages only add config files.
3. One container per screen or dialog. Child views stay presentational and receive props.
4. Cut the docs hard. Checkable rules become lint rules or tests. Each feature gets a `CLAUDE.md` of at most 40 lines. Root `CLAUDE.md` shrinks to an index of about 60 lines. Bug history goes to the git log.
5. Harness: a Stop-hook quality gate, a test command scoped to changed code, and an invariant-reviewer subagent. No `/new-feature` scaffolding skill.

## Target layout

```
src/
  app/        App, router, MainLayout, tabs. The only code importing every feature.
  ui/         theme, PageShell, EmptyState, FormDialog, AmountField, Stat, ConfirmDelete,
              providers (Currency, Notification), hooks (useSave, useLoaded, useDraft, ...), UIUtils
  shared/     pure kernel, imports nothing else: DateUtils, Currency*, IRRCalculator, Logger,
              MoneyFormat, Coercion, Concurrency, ValidationIssue, AbstractSchedule, Frequency
  platform/   database.ts, tables.ts (registry), CalendarDateFields, rehydrateDates, databaseEvents,
              sync/, backup, settings and currency repos and services, ScriptExecutor
  features/
    expense/   index.ts CLAUDE.md + entity, service, repo, containers, page, dialog, charts, tests
    loan/      loan, emi, payment
    wealth/    asset, investment, sip, goal, allocation, AllocationDrift, ScheduleProcessor
    journal/
    dashboard/ aggregator: DashboardService + page
    settings/  aggregator: Settings page, currency, target allocation, Claude settings
    bridge/    aggregator: BridgeService, BridgeConnectionService, BridgeClient
```

**Import rules (ESLint `no-restricted-imports` with per-folder overrides):**
- `shared` imports nothing else in the codebase.
- `platform` may import `shared`, plus `import type` from a feature's `index`, for the row interfaces.
- `ui` may import `shared` and `platform`.
- The core features (`expense`, `loan`, `wealth`, `journal`) may import `shared`, `platform` and `ui`. They never import each other.
- The aggregator features (`dashboard`, `settings`, `bridge`) may also import another feature, through its `index` only.
- `app` may import anything, through a feature's `index`.
- Deep imports into another feature (`@/features/x/...`) are banned everywhere.

## Phases (one session each, one commit each, suite green)

The tracking copy lives in the repo at `docs/superpowers/specs/2026-12-04-modular-codebase-design.md` with checkboxes. Each session ticks its phase and records the before and after numbers.

Run the restructure sequentially. Each move rewrites imports across the tree, so parallel moves would conflict. Parallel work is the payoff after Phase 9.

- [x] **0. Ground.** Copy this plan into the repo spec path above and commit.
  - Add `.remember/**`, `graphify-out/**` and `docs/**` to the eslint `ignores` (`eslint.config.mjs:13`).
  - Add `pnpm test:run` to `.github/workflows/deploy.yml` after `quality`.
  - Add script `"test:changed": "vitest run --changed"` to `package.json`. It is Vitest's built-in run of the tests related to changed files, and it is the feature-scoped test command. `pnpm test:run src/features/<x>` covers the explicit case.
- [x] **1. Table registry** (removes the ~10 hand-kept lists, the main source of parallel conflicts).
  - Create `src/data/tables.ts` (it moves to `platform/` in Phase 2) holding one array of `{ name, schema, days, instants }`.
  - Derive from it: the Dexie `stores({...})` block (byte-identical strings, still `version(14)`), `ALL_TABLES`, `setupCalendarDates`, `CALENDAR_DATE_FIELDS`, `rehydrateDates`' `DATE_FIELDS`, `AutoSyncService.startListening()`, the `Syncer` build, clear and `bulkPut` lists, and `BackupService` export, `clearAllData` and `bulkAdd`.
  - Keep the `CalendarDateFields.ts` comment that says why each instant is excluded, beside the registry entries.
  - Existing tests guard it: `SyncE2E`, `BackupService`, `CalendarDateFields`, `rehydrateDates` and `Deletion` must pass unchanged.
- [x] **2. Skeleton.** Use `git mv` to create `shared/`, `platform/` and `ui/`, then rewrite imports with a throwaway node script kept in the scratchpad, not committed.
  - Fix the `@/` aliases in `tsconfig.json` and `vite.config.ts` if needed.
  - Add the boundary lint rules for `shared`, `platform` and `ui` now.
- [x] **3. journal** (the pilot, because it is the smallest). Move its files into `features/journal/`, write `index.ts`, and turn `src/domain/entities/journal/CLAUDE.md` into the feature `CLAUDE.md`. Record the procedure that worked as a "Move recipe" section of the spec, which later phases follow.
- [x] **4. expense.** Move it, apply the one-container-per-screen rule, and add the index and `CLAUDE.md`.
  - Add a lint rule banning `CurrencyConverter` imports inside `features/expense/`. That rule replaces the root `CLAUDE.md` paragraph on expense conversion.
- [x] **5. loan** (loan, emi, payment). Merge the `emi/` and `payment/` child containers into the screen containers where they only pass data down.
- [x] **6. wealth** (asset, sip, investment, goal, allocation, market drift). Absorb the relevant halves of `src/domain/entities/CLAUDE.md` and `src/domain/market/CLAUDE.md`.
- [x] **7. aggregators**: dashboard, settings and bridge. `BridgeService`'s `KINDS` imports validators through each feature's `index`.
- [x] **8. Rules into code, docs cut.**
  - Add `no-restricted-syntax` outside `shared/DateUtils.ts` and `ui/UIUtils.ts`. It bans `.setMonth`, `.getMonth`, `.getDate`, `.setDate`, `.toLocaleDateString` and multi-argument `new Date(y, m, ...)`. Fix any existing hits.
  - Add `no-console` and `no-alert` if they are missing.
  - Delete `.github/{copilot-instructions,domain-patterns,technical-guide,workflow-guide}.md` and merge `TODO.md` into `FUTURE_PLANS.md`.
  - Rewrite root `CLAUDE.md` to about 60 lines: commands, layout and import rules, links to the feature `CLAUDE.md` files, and the invariants no lint rule can express (sync replace semantics, `withoutScheduling`, version bumps on row-shape change, draft not clobbered).
  - `src/data/sync/CLAUDE.md` moves with `platform/sync/` and is trimmed.
- [x] **9. Harness.**
  - Add a Stop hook in `.claude/settings.json`. It is a script `.claude/hooks/quality-gate.sh` that does nothing unless `git diff --name-only HEAD` touches `src/`. Otherwise it runs `pnpm -s type-check && pnpm -s lint && pnpm -s test:changed` (~10s) and exits 2 with the failures, so Claude must fix them before stopping.
  - Add `.claude/agents/invariant-reviewer.md`: a read-only subagent that reviews a diff against the feature `CLAUDE.md` invariants and the root list.
  - Document in root `CLAUDE.md` how to run features in parallel: one worktree per feature, with `pnpm test:run src/features/<x>`.
  - Run `graphify update .`.

## Reuse, do not rebuild

- `ALL_TABLES` and `readAllTables` in `src/data/database.ts` are the seed of the registry.
- `CALENDAR_DATE_FIELDS` (`src/data/CalendarDateFields.ts`) and `DATE_FIELDS` (`src/data/rehydrateDates.ts`) collapse into registry fields.
- `isNoOpUpdate`, `AutoSyncService.withoutScheduling` and `emitDatabaseReplaced` stay as they are and only move.
- Vitest `--changed` is built in, so no custom affected-tests script is needed.

## Verification (every phase)

- `pnpm quality && pnpm test:run && pnpm build`. The build catches broken imports that tests do not cover.
- After any phase that touches date code (1, 8), run `for tz in UTC America/New_York Europe/London Asia/Kolkata; do TZ=$tz pnpm test:run; done`.
- After a phase that touches the bridge (7), run `pnpm --filter wealth-atlas-mcp test`.
- No browser testing (user preference). Unit tests and the build only.
- After each phase, record in the spec: files and folders per feature, root `CLAUDE.md` lines, and total guidance lines. Baseline: Expense 17 files in 7 dirs, root `CLAUDE.md` 187 lines, guidance ≈2,140 lines.
- Run `graphify update .` after each phase.

## Risks

- The Dexie `stores()` strings generated in Phase 1 must equal today's exactly. Otherwise a schema diff forces a version bump and locks out other devices. Assert it with a test that compares the generated strings to the literal table.
- The import rewrites are mechanical, but the `vi.mock` paths in tests also need updating. Grep `vi.mock(` in every phase.

## Move recipe

Worked for journal (Phase 3). One feature per session, one commit.

1. **Map it.** `git grep -n "<Entity>|<Service>|<Container>|<Page>|validate<Entity>" -- src mcp` to list the feature's files and every outside importer. Note what the feature itself imports from *other* features: each one is either shared vocabulary (move it to `shared/`, as `AssetCategory` was) or a real dependency (keep it, one-way, and say so in the feature `CLAUDE.md`).
2. **Move.** Write `[[old,new],...]` to `moves.json` and run the scratchpad `move.mjs` (`git mv` + rewrite of every `from`/`import()`/`vi.mock` specifier + path mentions in `.md`/config). Same-folder targets become `./X`, others `@/...`. Then `find src -type d -empty -delete`. Folder is **flat**: entity, repository, service, containers, pages, views, dialogs side by side.
3. **Pull its validator out of `EntityValidators.ts`** into the entity file, and its `describe` block out of `EntityValidators.test.ts` into `<Entity>.test.ts` beside it. Generic checks (`isUsableDate`, `isPositiveNumber`, `validateCurrency`) are in `shared/ValidationIssue.ts`; move any other one the feature needs there too.
4. **`index.ts`** exports only what outside importers use (container for the router, service + validator for `BridgeService`, row type for `database.ts` as `export type`). Repoint them: `sed -i '' "s#'@/features/<x>/[A-Za-z]*'#'@/features/<x>'#"`, then merge any duplicate imports.
5. **`CLAUDE.md`** in the folder: the old subsystem doc's invariants + a 3-line "Module" note (contents, public API, cross-feature deps, test command). ≤ 40 lines.
6. **Verify:** `pnpm -s format && pnpm quality && pnpm test:run && pnpm build`; `git grep` the old paths (excluding `docs/`, `graphify-out/`); `graphify update .`; tick + log + commit.

The lint already bans deep imports (`@/features/x/...`) everywhere and features importing `@/app`; tests are exempt.

## Progress log

- 2026-12-04 Phase 0: lint ignores `.remember/`, `graphify-out/`, `docs/`; CI runs unit tests; `pnpm test:changed` added.
- 2026-12-04 Phase 1: `src/data/tables.ts` is the one table list (schema, `days`, `instants`, `SCHEMA_VERSION`); Dexie stores, `ALL_TABLES`, date hooks, `CALENDAR_DATE_FIELDS`, `DATE_FIELDS`, auto-sync listener, `Snapshot.data` and `BackupData` derive from it. New table = 1 registry entry + 1 typed `Table` field (was ~10 edits). `tables.test.ts` pins the v14 schema strings. Net −119 lines; 390 tests green in 4 TZs. (Syncer/backup export, clear and restore already went through `ALL_TABLES`.)
- 2026-12-04 Phase 2: 74 files `git mv`'d into `src/shared/` (25, pure kernel incl. `Settings`/`CurrencyRate` entities), `src/platform/` (17 + `sync/` 13: Dexie, registry, date hooks, sync, backup, currency/settings repos+service, `ScriptExecutor`, `ScheduleProcessor` — the last because loan *and* wealth use it) and `src/ui/` (26, flat: theme, common components, `AmountField`/`FormDialog`/`ConfirmDeleteDialog`/`RecordTable`/`ScheduleDurationFields`, providers, hooks). `@/*` alias already generic, no config change. Boundary lint via `boundary()` in `eslint.config.mjs` (tests exempt; platform may `import type` from domain). Left for their feature phase: `ScriptTemplate`, `assetValueEvents`. 390 tests green (UTC, New York), build OK.
- 2026-12-04 Phase 3: `src/features/journal/` (8 files, 1 dir; was 6 files in 5 dirs + validator/test inside the shared `EntityValidators`). `validateDecisionEntry` + its tests moved beside the entity; `isUsableDate`/`isPositiveNumber`/`validateCurrency` exported from `shared/ValidationIssue.ts`; `AssetCategory` → `shared/` (journal, wealth, settings all name it). Journal → wealth (`AllocationPolicyService`) stays, one-way. Lint: features may not import `@/app` or another feature's internals; `platform` may `import type` from a feature index. Move recipe written. 390 tests green, build OK.
- 2026-12-04 Phase 4: `src/features/expense/` (19 files, 1 dir; was 17 files in 7 dirs + validator/test in `EntityValidators`). `validateExpense` + tests beside the entity. One container per screen: `ExpensesPage` no longer mounts `ExpenseFormContainer`; the screen container owns both dialogs and the page takes `onAdd`. Lint: no `CurrencyConverter` import and no `.converter` read in `features/expense/` (replaces the root paragraph, now in the feature `CLAUDE.md`). Root `CLAUDE.md` 187 → 180 lines; its "child view with its own container" rule rewritten to one container per screen. 390 tests green, build OK.
- 2026-12-04 Phase 5: `src/features/loan/` (24 files, 1 dir; was 22 files in 9 dirs + 3 validators/tests in `EntityValidators`). `validateLoan`/`validatePayment`/`validateEMI` beside their entities (tests in `Loan.test.ts`); `validateSchedule` (shared by SIP and EMI) → `shared/AbstractSchedule.ts`. `ScheduleRowView` → `ui/`, typed on `AbstractSchedule` instead of `SIP | EMI`. The `emi/` and `payment/` form containers own their dialog's save, so they stay (one container per dialog); `LoansPage` no longer mounts `LoanFormContainer`. The Loans half of `domain/entities/CLAUDE.md` moved to the feature `CLAUDE.md`. Lint for "core features never import each other" waits for Phase 6, when wealth exists (journal → wealth is the one allowed edge). `move.mjs` now retries on a busy `index.lock`; scratch `merge.mjs` merges repointed imports. 390 tests green (UTC + New York), build OK.
- 2026-12-04 Phase 6: `src/features/wealth/` (50 files, 1 dir; was 48 files in 16 dirs). `EntityValidators.ts` moved whole (every validator left in it is wealth's). `BridgeService` read `AllocationRepository` directly; now `GoalService.getAllocations`, so no repository is public. `AssetsPage`/`GoalsPage` no longer mount form containers. Lint: `loan`, `wealth`, `expense` may import no feature; `journal` only `@/features/wealth` (probed). `domain/entities` + `domain/market` `CLAUDE.md` split into `shared/CLAUDE.md` (IRR, schedules, currency) and the wealth `CLAUDE.md` (81 lines — over the 40 target; Phase 8 trims). Root `CLAUDE.md` 181 lines. Left in `src/domain/services`: Bridge*, Dashboard*, and the two cross-feature tests (`Deletion`, `ScheduleUpdate`) — Phase 7. 390 tests green (UTC + Kolkata), build OK.
- 2026-12-04 Phase 7: `features/dashboard` (5 files), `features/settings` (10), `features/bridge` (7, with its `CLAUDE.md` from the root paragraph). `src/domain/` and `src/data/` are gone; `Deletion.test`/`ScheduleUpdate.test` (real-Dexie, cross-feature) moved to `platform/` beside `SyncE2E`. `SETTINGS_SECTIONS` left `app/router/navigation.ts` for `settings/settingsSections.ts` (only settings used it; features may not import `@/app`). `SettingsPage` no longer mounts section containers: `SettingsContainer` passes `sectionContent`. Lint config drops the `@/domain`/`@/data` patterns. Root `CLAUDE.md` architecture section now describes the modules (178 lines). Bug found: `move.mjs` rewrote `../../../mcp/relay.js` as `@/relay.js` (fixed; earlier commits checked, none affected). 390 tests green in 4 timezones, mcp tests 6/6, build OK.
- 2026-12-04 Phase 8: lint now bans `get/set{Month,Date,FullYear,Day}`, multi-argument `new Date(...)` and `toLocaleDateString` without `timeZone` outside `DateUtils`/`UIUtils` (probed; one test fixed to `Date.UTC`, the journal's `createdAt` instant opts out inline); `no-alert` added (the restore `confirm` opts out inline: it guards a wipe), `no-console` warn → error. Deleted `.github/{copilot-instructions,domain-patterns,technical-guide,workflow-guide}.md`; `TODO.md` merged into `FUTURE_PLANS.md` (done and duplicate items dropped). Root `CLAUDE.md` 178 → 71 lines: the date rationale moved to `shared/CLAUDE.md`, versioning/registry/settings/replaced-database to a new `platform/CLAUDE.md`, container hooks and look to a new `features/CLAUDE.md` (the app's `CLAUDE.md` never loads while working in a feature). `platform/sync/CLAUDE.md` 162 → 71 (history left to git), wealth 81 → 58, `app/CLAUDE.md` 56 → 18 (stale `common/`/`utils/`/`theme/` paths gone). Guidance 1,459 → 611 lines. 390 tests green in 4 timezones, build OK.
- 2026-12-04 Phase 9: `.claude/hooks/quality-gate.sh` as a project Stop hook: silent unless `src/` has uncommitted changes, else `type-check && lint && test:changed` (~6 s), exit 2 with the last 60 lines on failure; honours `stop_hook_active` (one forced fix, no loop). Pipe-tested on a clean tree (0), a lint-breaking probe (2), the re-entry case (0) and a valid change (0). `.claude/agents/invariant-reviewer.md`: read-only (Read/Grep/Glob/Bash), loads the `CLAUDE.md` chain for the touched dirs and checks the diff against the rules lint cannot. Root `CLAUDE.md` gains "Working on it" (gate, reviewer, one worktree per feature) — 81 lines. Restructure complete.
