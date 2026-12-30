# Wealth Atlas

A local-first personal wealth tracking PWA. Track your investments, expenses, loans, and financial goals — all in your browser, with optional cloud sync.

**Live app: [wealthatlas.github.io](https://wealthatlas.github.io/)**

## What it does

Wealth Atlas gives you a unified view of your financial life across six domains:

**Assets & Investments**  
Track stocks, mutual funds, fixed deposits, real estate, and gold. Each asset type uses the right valuation strategy — market-based pricing for equities, fixed-income for FDs, and maturity-based for structured products. Buy/sell transactions are recorded with quantity and unit price; portfolio value is computed at runtime, never stored.

**SIPs (Systematic Investment Plans)**  
Define recurring investments once. On startup, pending SIPs are automatically converted into transactions so your portfolio stays current without manual entry.

**Expenses**  
Log spending with categories and an essential/non-essential flag.

**Loans**  
Track loan payment schedules, detect overdue EMIs, and compute IRR using Newton-Raphson — useful for comparing actual loan cost against the stated rate.

**Goals**  
Map assets to named financial goals with percentage-based allocations. Targets are inflation-adjusted so you're planning in real terms.

**Dashboard**  
An aggregated view across all domains — portfolio value, allocation breakdown, recent activity, and goal progress.

## Tech stack

- **React 18** + **TypeScript 5** — UI and type safety
- **Vite** — fast dev server and build
- **Material-UI** — component library (no custom CSS)
- **Dexie (IndexedDB)** — local-first storage
- **PWA** — installable, offline-capable
- **AWS API (optional)** — sync layer behind `VITE_SYNC_API_URL`

## Architecture

Local-first: every figure is computed on read from what is stored in IndexedDB, and sync replaces the whole database through an encrypted blob. Layers are enforced by lint: `shared` ← `platform` ← `ui` ← `features` ← `app`, one folder per feature under `src/features/`. See [CLAUDE.md](CLAUDE.md) for the rules and the `CLAUDE.md` beside each subsystem.

## Repository layout

| Path | What it is |
|---|---|
| `src/` | The app (React PWA) |
| `sync/` | Optional AWS backend (Lambda + DynamoDB) for encrypted sync |
| `mcp/` | Tools that let Claude read and write your data through the app, look up funds and stocks and review your investments ([setup](mcp/README.md), [how it works](docs/claude.md)) |

The live site is built from this repo and published to [WealthAtlas/wealthatlas.github.io](https://github.com/WealthAtlas/wealthatlas.github.io) by CI; do not edit that repo by hand.

## Contributing and roadmap

Work is tracked in [Issues](https://github.com/WealthAtlas/wealth-atlas/issues) and the [project board](https://github.com/orgs/WealthAtlas/projects/3). Never put balances, account details or keys in an issue.

## Quick start

```bash
pnpm install
pnpm dev          # http://localhost:3000
```

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Dev server |
| `pnpm build` | Production build |
| `pnpm build:check` | TypeScript check + build |
| `pnpm test:run` | Single test run |
| `pnpm test` | Watch mode |
| `pnpm lint` | ESLint (0 warnings allowed) |
| `pnpm lint:fix` | Auto-fix ESLint issues |
| `pnpm type-check` | TypeScript validation |
| `pnpm quality` | type-check → lint → format:check |

## Sync configuration (optional)

The backend lives in [`sync/`](sync/README.md); deploy your own from there.

```bash
cp .env.example .env.local
# Then set in .env.local:
VITE_SYNC_API_URL=https://your-api-endpoint.com
```

If unset, defaults to the bundled dev endpoint.
