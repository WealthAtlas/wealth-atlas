# Asset year-end values Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One stored value per closed year per asset, editable by hand and by Claude, that the timeline's past points pass through.

**Architecture:** A `yearEndValues` map on the asset row. `Asset` turns it (plus real recorded values) into known points and fills past dates between them with Modified Dietz, a pure function in `src/shared`. A detail-page card edits it; the bridge's asset kind merges into it.

**Tech Stack:** TypeScript, React 18, MUI v7, Dexie, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-10-asset-year-end-values-design.md`

## Global Constraints

- Work in worktree `../wealth-atlas-year-end`, branch `year-end-values`.
- An asset with no stored years must produce exactly today's figures.
- Calendar days are UTC (`utcDay`, `getUTCFullYear`); a year-end is `31 Dec Y` UTC midnight.
- Bump `SCHEMA_VERSION` 21→22, `SNAPSHOT_VERSION` 25→26, `BACKUP_VERSION` '9.0.0'→'10.0.0'.
- No `IRRCalculator.calculateFutureValueOnIRR` inside a segment (it rounds sub-year flows to a year).
- MUI only; money through `formatValue`; dates through `UIUtils.formatDate`.

## Review Focus

1. Asset with no transactions but stored years → value stays the recorded value (no crash, no 0).
2. Sold-out asset with a later stored year-end → the date after the sell still reads 0.
3. Stored year before the first transaction → ignored, date reads 0.
4. Matured policy with stored years → value after maturity unchanged from today.
5. Bridge update with only one year → other stored years survive.

---

### Task 1: Modified Dietz segment value (shared kernel)

**Files:** Create `src/shared/ModifiedDietz.ts`, `src/shared/ModifiedDietz.test.ts`

**Interfaces — Produces:**
```ts
export interface ValuePoint { date: Date; value: number }
export interface Flow { date: Date; amount: number }
/** Value on `on` (p0.date ≤ on ≤ p1.date), exact at both ends; flows strictly after p0.date. */
export function segmentValue(p0: ValuePoint, p1: ValuePoint, flows: Flow[], on: Date): number
```

- [ ] Tests: exact at `p0` and `p1`; no flows, 100→110 over a year → midpoint (day 182.5) ≈ 105;
  a buy of 100 on 1 Jul with p0=0 at 1 Jan, p1=110 at 31 Dec → value on 30 Jun = 0, on 1 Jul = 100;
  `W(p1) ≤ 0` (p0=0, no flows, p1=50) → linear in time; flows after `on` ignored.
- [ ] Implement: `G = p1.value − p0.value − Σflows≤p1`, `W(t) = p0.value·(t−p0) + Σ amount·(t−tᵢ)` for
  `tᵢ ≤ t`; result `p0.value + Σflows≤on + G·W(on)/W(p1)`, or `G·(on−p0)/(p1−p0)` when `W(p1) ≤ 0`.
- [ ] `pnpm vitest run src/shared/ModifiedDietz.test.ts` passes.

### Task 2: Asset field, validation, versions

**Files:** Modify `src/features/wealth/Asset.ts`, `src/features/wealth/EntityValidators.ts` (+ test),
`src/platform/tables.ts`, `src/platform/sync/Syncer.ts`, `src/platform/BackupService.ts`, any test pinning those versions.

**Interfaces — Produces:**
- `IAsset.yearEndValues?: Record<string, number>`
- `Asset.yearEndValues: Readonly<Record<string, number>>` (absent → `{}`)
- `Asset.tracksYearEnds(): boolean` — market or maturity model
- `validateAsset` issues on field `yearEndValues`.

- [ ] Tests (`EntityValidators.test.ts`): current year rejected (message mentions "latest value"),
  next year rejected, `"20x3"` rejected, −1 / `NaN` / `Infinity` rejected, 0 accepted, absent accepted.
- [ ] Implement field, constructor default, validation, version bumps.
- [ ] `pnpm vitest run src/features/wealth src/platform` passes.

### Task 3: Valuation with known points

**Files:** Modify `src/features/wealth/Asset.ts`, `src/features/wealth/Asset.test.ts`

**Interfaces — Consumes:** Task 1 `segmentValue`, Task 2 field. **Produces:**
`Asset.getMissingYearEnds(today: Date): number[]` (oldest first).

- [ ] Tests:
  - fixture without stored years: `getValueOn` for 5 past month-ends equals the pre-change values (snapshot the current numbers first);
  - stored 2023 & 2024 → `getValueOn(31 Dec 2023)` and `(31 Dec 2024)` equal them exactly;
  - mid-2024 point lies between them, with a mid-year buy counted;
  - manual value dated Jun 2025 older than stored 2025 year-end (today in 2026) → `getValue()` = year-end + money added since, `getMarketValueDate()` = 31 Dec 2025;
  - Review Focus 1–4;
  - `getMissingYearEnds`: first buy 2021, stored 2022, today 2026 → [2021, 2023, 2024, 2025]; sold out in Mar 2024 → stops at 2023; matured 2024 → stops at 2023; fixed income → [].
- [ ] Implement: latest year-end joins `getMarketValue`/`getMarketValueDate` (market) and the surrender-value branch (maturity, before maturity) as "newest wins". In `getValueOn` for past dates before the latest known point, when the asset has stored years: known points = stored years with year ≥ first-transaction year, the manual value, the current script value, maturity amount at `maturityDate`; build `P0` (or `{firstTx − 0, 0}`), `P1`, flows from `getInvestments`, call `segmentValue`. Sold-out and before-first-transaction rules run first.
- [ ] `TZ` loop over `src/features/wealth` passes.

### Task 4: Year-end card and edit dialog

**Files:** Create `src/features/wealth/YearEndValuesView.tsx`, `YearEndValuesFormContainer.tsx`,
`YearEndValuesFormDialog.tsx`; modify `AssetDetailPage.tsx`, `AssetDetailContainer.tsx`.

**Interfaces — Consumes:** `Asset.yearEndValues`, `getMissingYearEnds`, `tracksYearEnds`,
`AssetService.updateAsset(row, { refreshValue: false })`.

- [ ] Card (hidden unless `tracksYearEnds()`): rows of stored + missing years, newest first; missing reads "missing".
- [ ] Dialog: `FormDialog` + `useDraft` + `useSave`; one `AmountField` per year from the first missing/stored year to last year; blank removes. Validation errors come from `validateAsset`.
- [ ] `pnpm quality` clean.

### Task 5: Bridge and Claude docs

**Files:** Modify `src/features/bridge/BridgeService.ts` (+ test), `mcp/server.js`,
`.claude/skills/wealth-record/SKILL.md`, `src/features/bridge/CLAUDE.md`.

- [ ] Tests: update with `{ yearEndValues: { "2024": 5 } }` keeps stored 2023; `{ "2023": null }` removes it; a current year is rejected; `list` returns `missingYearEnds` per asset; `overview` returns `yearEndGaps`.
- [ ] Implement a `yearMap` field type that merges into the stored map; `yearEndGaps` from active assets.
- [ ] `pnpm test:run src/features/bridge` passes.

### Task 6: Docs, review, ship

- [ ] Update `src/features/wealth/CLAUDE.md` (value models) and `computeTimelineData` comments.
- [ ] Full test run in 4 TZs, `pnpm quality`, `invariant-reviewer` on the diff, fix findings.
- [ ] Commit on the branch; merge, push and close #54 after the user approves; `graphify update .`.
