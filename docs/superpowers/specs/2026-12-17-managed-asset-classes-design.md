# Managed asset classes

**Why.** Asset classes are a fixed enum, so the Target allocation screen cannot gain or lose a row.
The user wants to manage them in Settings, with logic that is simple to maintain. Existing data may
be migrated.

## Design

One list. `ISettings.targetAllocation` already holds one entry per class, so it *is* the class list:
`{ category, targetPercent?, bandPercent? }`. An entry with no `targetPercent` is a class with no
target. An empty list reads as `DEFAULT_ASSET_CLASSES` (today's seven, no targets).

- `Asset.assetClass` is a string and required. A row without one reads as `Other`.
- `validateAssetClasses(classes, inUse)` holds every rule: a name, no duplicates (ignoring case),
  percentages in range, at most 100% in all, and no class missing that an asset still uses.
- Settings → Target allocation adds and removes rows; the asset form offers the list.
- The bridge writes the list whole, as before, and refuses an asset whose class is not on it.
- Deleted: the `AssetClass` enum, the old-category translation, the "guessed" class and its chip.
- A target saved as 0% shows `0`, not a blank field (`NumberField`).

## Approaches

1. **One list (chosen).** Nothing to keep in step, and the stored rows are already valid.
2. A separate `assetClasses: string[]` beside the targets: two lists that must agree.
3. A table with ids: easy renames, but every asset and target is converted and joined.
4. Free text on the asset, like `account`: a typo makes a class, and there is nothing to manage.

## Data

Before release, save the class each asset reads as today onto its row, and drop Crypto from the list
(no asset uses it). Both are ordinary bridge writes, so no migration code ships. A backup older than
that restores its unclassified assets as `Other`.

## Category removed (same day)

`Asset.category` (a free label) and the `AssetCategory` suggestions are gone: the asset class is the
one grouping, for the list's filter and groups as well. In the live data the label only added
"Mutual Funds" against "Index Fund", inconsistently. Its one other job, starting a Fixed Deposit on
the Fixed income model, goes with it: a new asset starts at Market value. A category already on a row
is ignored, not rewritten. Expenses keep their category.

## Not included

Rename (add the new class, move the assets, remove the old one: one batch through Claude),
reordering, colours. The stored names `targetAllocation` and `category` stay: renaming them would
need migration code in sync and backup for no change in behaviour.
