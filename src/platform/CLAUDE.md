# Platform: the store, the table registry, backup

Sync has its own `sync/CLAUDE.md`.

**One registry.** `TABLES` in `tables.ts` is the only list of tables. The Dexie schema,
`ALL_TABLES`, the calendar-date hooks, `rehydrateDates`, the auto-sync listener, backup and the sync
snapshot all derive from it, so a new table is one entry there plus its typed `Table` field on
`WealthAtlasDB`. An entry's `days` are UTC calendar days; its `instants` keep their time, and the
comment beside each says why (that comment is the load-bearing part). `tables.test.ts` pins the
schema strings, so changing one fails until `SCHEMA_VERSION` is bumped.

**A row-shape change bumps three versions:** `SCHEMA_VERSION` (`tables.ts`), `SNAPSHOT_VERSION`
(`sync/client.ts`) and `BACKUP_VERSION` (`BackupService`; bump its *major*, the only part an
older build compares). None has a migration chain, by design. An
older snapshot or backup imports as it stands: a field added since reads as absent (that is what the
entity defaults are for) and one removed since is ignored. Only a newer one is refused
(by the sync client and `upgradeBackupData`), because importing a shape this build cannot name
drops fields and the next push writes the truncated copy over the cloud. Dexie gets one
`version().stores()` and no `upgrade()`: it diffs against what the device holds, and a table set to
`null` (`memories`) is removed. A genuine row rewrite would be a new `version(n).upgrade()` run inside
`AutoSyncService.withoutScheduling`.

**Dates.** The Dexie hooks (`CalendarDateFields.ts`) truncate calendar-day columns on write and the
entity constructors on read, so no repository can forget. There is no date migration: no repository
runs an indexed date-range query, so a legacy row is correct once read and cleaned on its next write.

**JSON rows** (backup, sync snapshot) go through `rehydrateSnapshotDates` before being written, or the
Date columns land as strings. `readAllTables` drops the retired AI settings fields (and their API
keys) from every backup and snapshot.

**Settings.** Every preference the Settings page edits lives in the `settings` singleton (`ISettings`):
primary and rate currency, the currency list and rates, target allocation. So it travels through sync and backup.
Only the sync identity (key id and passphrase, kept by the sync client) is device-local.

**A replaced database.** A sync pull and a backup restore replace every table at once, and both call
`emitDatabaseReplaced()`. Anything holding synced state subscribes with `useDatabaseReplaced`, or
`useDatabaseVersion` when it reads during render. A loader keyed on `converter` already re-runs,
because `CurrencyProvider` subscribes. An editable draft adopts the new value only while it is clean.

**The runner** (`Runner.ts`, `Claude.ts`). Whoever has its access key can run anything on the Mac. So the key, its address and Claude's
command are only in this browser's `localStorage`, never in a table, a log or the bridge, and **no value script runs in a page that has
the key**, also when the runner is away, and none has run in a page that takes one (`prepareForKey`). Outside the page they run in Node
inside macOS's sandbox: loosen neither. The app decides what is run; the runner knows nothing of Claude.

**Automatic backup** (`AutoBackupService`, `BackupMarks`). A browser with the runner's key writes a copy to the Mac's disk within a
minute of a change and once a day, in the format of an exported file but without secrets, so an older copy can be imported by hand. The
sync hooks and `replaceAllTables` mark a change, so price refreshes alone wait for the daily copy. An empty database is never written, a
restore first saves what is there (under `replaced`, with its own rotation), and a dev server writes under its own name. No key (a phone): Export Data is the only copy.

**Insights** (`InsightService`; the shape and its rules in `shared/Insight.ts`). What Claude found on an asset, goal, loan or the portfolio: the
newest per item and topic. They live here because `wealth`, `loan` and `plan` all show them; `ClaudeCheck` is what asks, waits and saves, with one spec per kind. Its text comes from outside, so it is rendered as
plain text and a link only when it is https. Deleting an asset, goal or loan deletes its insights in the same transaction: another device can give the
id out again. Design: `docs/insights.md`.

**Tests.** The one exception to "no repository tests": `SyncE2E`, `Deletion`, `ScheduleUpdate`, `BackupService`
`AutoBackupService` and `CurrencyService` run the real Dexie store through `fake-indexeddb`.
