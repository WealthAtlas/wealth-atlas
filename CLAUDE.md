# CLAUDE.md

Wealth Atlas is a local-first React 18 PWA for personal wealth tracking (Vite, TypeScript, MUI v7,
Dexie/IndexedDB): assets with investments and SIPs, goals, loans with EMIs and payments, expenses
and an investment plan. One user on a phone and a laptop, synced through an encrypted blob.

## Commands

```bash
pnpm dev                     # localhost:3000
pnpm quality                 # type-check → lint (0 warnings) → format:check; once, before committing
pnpm format                  # Prettier write over src/
pnpm test:run                # all tests; `pnpm test:changed` for those touching changed files
pnpm test:run src/features/<x>   # one feature
pnpm build
for tz in UTC America/New_York Europe/London Asia/Kolkata; do TZ=$tz pnpm test:run; done  # date code
```

`mcp/` (Claude's tools) is a separate pnpm package that root lint and tests do not cover:
`pnpm --filter wealth-atlas-mcp test`. The sync client is the package `wealth-sync`, pinned in
`package.json` by the address of its release; it and the AWS backend live in `../wealth-sync`.

## Layout

- `src/shared/` — the pure kernel: dates, currency, IRR, schedules, Logger.
- `src/platform/` — the Dexie store, table registry, sync, backup, currency and settings services.
- `src/ui/` — shared components, providers and hooks.
- `src/features/<x>/` — one flat folder per feature, public API in `index.ts`. Core: `expense`,
  `loan`, `wealth`, `plan`. Aggregators: `dashboard`, `settings`, `bridge`. `logs` shows what `Logger` keeps.
- `src/app/` — the shell: `App.tsx`, router, layout.
- `mcp/` — the tools Claude gets, one folder per subject: `bridge` (the user's data through the open
  app), `funds` (Indian fund NAVs), `market` (costs, valuation and holdings from Yahoo), `review` (the
  investment review's arithmetic). How the parts fit together: `docs/claude.md`.
- `.claude/skills/` — what Claude does with them: `wealth-review`, `wealth-record`, `wealth-import`.

`boundary()` in `eslint.config.mjs` enforces shared ← platform ← ui ← features ← app. A feature is
reached only through its `index.ts`, and core features never import one another. Data
flows Container → Service → Repository → entity; never skip a layer.

## Rules no lint rule checks

- One `*Container.tsx` per screen or dialog; `*Page`, `*Dialog` and `*View` only render their props.
- Every figure is computed on read, never stored. Validation lives beside its entity, never in a
  dialog. User-visible failures go through `useNotification()`; `Logger` is for diagnostics: the console and the Logs page, in memory only, never keys or whole records.
  MUI components only, no custom CSS.
- `Currency` is stored as an ISO code (`INR`). `IInvestment.totalAmount` is never negative (0 only on
  a buy that adds units: a split or bonus); the direction is `type`.
- A date the user enters is a UTC calendar day (`src/shared/CLAUDE.md`). Lint bans the local-time
  date methods. A dated amount converts at its year's rate (`docs/yearly-currency-rates.md`).
- Changing a persisted row shape bumps three versions; a new table is one `TABLES` entry
  (`src/platform/CLAUDE.md`). Every Settings preference lives in the synced `settings` singleton.
- Sync replaces the whole database and every push is a compare-and-swap. `withoutScheduling` wraps
  writes, never waiting; `isNoOpUpdate` keeps a no-change save from pushing; a pull or restore calls
  `emitDatabaseReplaced()` and an edited draft is never clobbered (`src/platform/sync/CLAUDE.md`).
- Startup never shows a blank page (`src/app/containers/shell/CLAUDE.md`).

Tests cover domain logic only (Vitest). No UI or repository tests, except the real-Dexie tests in
`src/platform/` (`fake-indexeddb`).

## Working on it

The shared way of working (plan first, then build fast; tests; docs) is in the workspace's `../CLAUDE.md`, which loads by itself. Only what is different here is below.

- Expensive mistakes here: sync, row shapes and versions, dates, and every money figure. Pages and wording are quick work.
- A Stop hook (`.claude/hooks/quality-gate.sh`) runs type-check, lint and `test:changed` when `src/`
  has uncommitted changes, and sends failures back to fix. Don't run them by hand first.
- The docs to search after a change: this file, the `CLAUDE.md` beside the code, the README and the skills.
- Before committing a change to `src/platform/`, a row shape, a write path or a container, run the
  `invariant-reviewer` agent on the diff.
- Parallel sessions: one git worktree per feature, each checked with
  `pnpm test:run src/features/<x>`. Two sessions in one feature, or in `shared`/`platform`/`ui`,
  will conflict; sequence those.

## Where the rest lives

Each `CLAUDE.md` loads when you work in its directory; read it before changing that code.
`src/features/CLAUDE.md` (container hooks and look), `src/features/<x>/CLAUDE.md` (plan, expense,
loan, wealth, bridge), `src/shared/CLAUDE.md` (dates, IRR, schedules, currency),
`src/platform/CLAUDE.md`, `src/platform/sync/CLAUDE.md`, `src/app/CLAUDE.md` (routing, startup
order),
`mcp/CLAUDE.md` (Claude's tools, how to add one). Backlog: GitHub Issues (`gh issue list`; see `FUTURE_PLANS.md`).

## graphify

`graphify-out/` holds a knowledge graph of the code. It is optional: go straight to the files when "Layout" or a `CLAUDE.md` says where to look.

- For a question across many files: `graphify query "<question>"`, `graphify path "<A>" "<B>"` or `graphify explain "<concept>"`.
- It can be behind the code. Run `graphify update .` (no API cost) before relying on it, not after every change.
