# Year-end values per asset (#54)

Decided 2026-12-10. Status: design, not built.

## Why

The net-worth timeline's past points are not history. `Asset.getValueOn(date)` works every past
date back from today's value at one IRR, so the curve is smooth and never shows a real fall.
Storing one value per closed year per asset makes the past points real.

## The rule (the user's words, applied to assets and already true for currency)

- **Current year:** the latest value, from the script (API) or the one the user typed.
- **Closed years:** one stored value per year. Entered by hand or by Claude through the bridge;
  never fetched, never refreshed. Past values never change, so nothing calls an API for them.
- **A missing closed year:** estimated on read, never stored, and listed as missing.

Currency already works this way (`CurrencyConverter` ignores a stored current year and uses
today's rate; a missing closed year is interpolated). No currency change.

## Goals

- Store a year-end value per asset per closed year, in the asset's own currency.
- Always editable by hand on the asset's detail page and through the bridge.
- Past timeline points pass exactly through the stored values.
- An asset with no stored years behaves exactly as today (no figure moves until a value is entered).

## Non-goals

- Fetching past values (no script, API or fund lookup writes a past year).
- Automatic capture of the year-end from the last recorded value in January. The user or Claude
  fills closed years, as for currency rates. Can be added later.
- Monthly or daily price history.
- Year-end values for fixed-income assets (the interest formula is already exact).
- A dashboard warning about missing years.

## Anti-goals

- Any figure for today moving because of this change on an asset with no stored years.
- A past year's value being overwritten by anything but an explicit user or Claude edit.

## Approaches considered

1. **`yearEndValues` map on the asset row** (picked by the user: the values belong to that asset).
   `{ "2023": 512000, "2024": 590000 }`, shaped like `currencyRates.byYear`. Travels with the asset
   through sync, backup and the bridge's asset kind. Changes a persisted row shape.
2. A separate table, one row per asset per year. Rejected: new table, repository, delete cascade
   and bridge kind for about ten numbers per asset.
3. Year-ends as a special transaction type. Rejected: it would mix valuations into the cash flows
   IRR and Invested read.

## Data

- `IAsset.yearEndValues?: Record<string, number>`: key a four-digit year, value the asset's worth
  on 31 Dec of that year in its own currency. Absent on old rows; the entity reads absent as `{}`.
- Applies to `MARKET_BASED` and `MATURITY_BASED`. On a `FIXED_INCOME` asset the field is kept if
  present (switching models back does not lose it) but ignored on read and not shown.
- Row-shape change: bump `SCHEMA_VERSION`, `SNAPSHOT_VERSION` and `BACKUP_VERSION` major
  (`src/platform/CLAUDE.md`). Both devices must update before the next sync.

## Validation (`validateAsset`, beside the entity)

- Each key is a four-digit year earlier than the current UTC year. A current or future year is
  rejected with a message saying the current year uses the latest value.
- Each value is a finite number ≥ 0 (0 is real: sold out, or a total loss).
- No lower bound on the year beyond the four digits: a value before the first transaction is
  allowed but has no effect (the asset held nothing then).

## Valuation (`Asset`)

### Known points

An asset with stored years has known points:
- each stored year `Y` as (31 Dec `Y`, value);
- the current recorded value at its date (manual or script, as today), when there is one.

Every real observation is a known point: an older manual value stays one even when a newer
year-end exists (stored 2023, manual June 2024, stored 2024 → the curve passes through all three).
For `MATURITY_BASED`, the maturity amount on `maturityDate` is also a known point, and a matured
policy's value is unchanged from today's code (maturity amount + money added after); stored years
only shape the dates before maturity.

**Latest value (my call):** the current value is the newest of the manual value, the script value
and the latest stored year-end. So entering last year's year-end in January, with an older
manual value, makes today's value that year-end plus money added since (never grown), as a manual
value works today. This lives in the shared accessors (`getMarketValue` / `getMarketValueDate`,
and the surrender-value branch for `MATURITY_BASED` before maturity), so the IRR, the stale badge,
`getReturnSince`, the "valued on" date and the bridge's value all follow it. A stale badge on an
asset whose newest value is a year-end older than 90 days is correct: it prompts an update.

### Past dates

For a date `d` up to today:
- **No stored years:** unchanged (today's code).
- **`d` on or after the latest known point:** unchanged (recorded value + money added since,
  never grown; a per-unit script price × units held).
- **`d` before the first transaction:** 0, as today.
- **Otherwise:** take the known point at or before `d` (or value 0 just before the first
  transaction when none) as `P0`, and the first known point after `d` as `P1`. Then

  `value(d) = P0.value + flows(P0, d] + G × W(d) / W(P1)`

  where `flows` is the net signed money in (`getSignedAmount`), `G = P1.value − P0.value −
  flows(P0, P1]` is the segment's gain, and `W(t)` is capital × time from `P0` to `t`:
  `P0.value × (t − P0) + Σ flow_i × (t − t_i)` over flows up to `t`. This is the Modified Dietz
  method: exact at both points, gain spread by how much money was in and for how long, closed form,
  no solver. If `W(P1) ≤ 0` (everything withdrawn early), spread `G` linearly in time instead.

  Do **not** use `IRRCalculator.calculateFutureValueOnIRR` here: it treats any flow under a year
  from the target as exactly one year, which would flatten every point inside a one-year segment.

- **Future dates** (goal projections): unchanged, own-currency IRR from today's value.

A segment spanning missing years (e.g. first purchase 2015, first stored year 2022) uses the same
formula; those years stay listed as missing.

### Per-unit holdings

A sold-out date still reads 0 (today's rule runs first). A stored year-end is a whole-position
value, never a per-unit price.

## Missing years

`Asset.getMissingYearEnds(today)`: closed years from the first transaction's year to last year,
without a stored value, for market and maturity models. An asset with no transactions lists none.
A closed or matured asset stops at the year **before** it closed (its closing year's year-end is
0 or the maturity payout, never missing): the close date is the maturity date, else the last
transaction's date (the closing sell). A total loss recorded as 0 with no sale is still active.

**Currency change (my call):** stored year-ends are not converted or cleared when the asset's
currency changes, the same as `manualValue` today.

## Timeline

`computeTimelineData` is unchanged: it already calls `getValueOn(date)` per month-end and converts
at that date's year rate. Update its comments ("never dips below the invested line" stops being
true with stored years).

## Where the user sees and edits it

Asset detail page, a "Year-end values" card (MUI only, presentational view + its own container):

```
Year-end values                     [Edit]
2024   ₹5,90,000
2023   ₹5,12,000
2022   — missing
```

- Rows: the missing years and stored years together, newest first, formatted with `formatValue`
  in the asset's currency.
- Edit opens one form dialog (`FormDialog`, `useDraft`, `useSave`) with one `AmountField` per
  year in the range; blank removes that year. Saves through `AssetService.update` (the existing
  asset write path, `isNoOpUpdate` intact).
- Not shown for fixed-income assets.

## Bridge (Claude)

- Asset kind gets a `yearEndValues` field. On update it **merges** into the stored map, like
  `currencyRates.byYear`; a year set to `null` removes it. Validated by `validateAsset`.
- `list_records` for assets returns the map and the missing years.
- `get_overview` adds `yearEndGaps: [{ assetId, name, years }]` for active assets, so Claude can
  offer to fill them.
- Update `mcp/server.js` field descriptions, `.claude/skills/wealth-record`, and the bridge
  `CLAUDE.md`.

## Tests (domain only)

- `Asset.test.ts`: no stored years → identical values to today on a fixture; exact at each stored
  point; Modified Dietz midpoint on a one-year segment with a mid-year buy; segment spanning
  missing years; `W ≤ 0` fallback; sold-out date reads 0; latest-value rule with a year-end newer
  than the manual value; maturity-based with a stored year.
- `EntityValidators.test.ts`: current/future year rejected, negative and non-finite rejected.
- `getMissingYearEnds`: range from first transaction, stops at closed/matured.
- Bridge merge and null-removal.
- Run under the four TZs.

## Docs to update

`src/features/wealth/CLAUDE.md` (value models), `src/features/bridge/CLAUDE.md`, close #54.

## Left to the builder

File layout inside `src/features/wealth/`, the container/view split for the card, how the dialog
lists the year range, and the exact `get_overview` shape beyond the fields named above.
