# Sync

The client is the package `wealth-sync`: encryption, versions, conflicts, push and pull. **Its rules are in
`../wealth-sync/CLAUDE.md` of the workspace** (github.com/WealthAtlas/wealth-sync): read them before changing anything here. Every sync replaces a whole
database, so every one may delete a device's work. This folder is what ties it to this app:

- `client.ts` — `createSync` with this app's tables, storage prefix and `SNAPSHOT_VERSION`. The prefix `sync.` never
  changes: linked devices hold their key under it.
- `AutoSyncService.ts` — the Dexie hooks that mark every edit as unpushed and schedule a push.
- `RowChanges.ts` — whether a write changes anything.

**The device pulls before it does anything else.** `App` runs `sync.pullQuietly()` before the SIP/EMI conversions and
`updateValues()`, because both write and converting against a stale database creates rows the cloud holds under other
ids. The 5-minute poll keeps a long-open tab current. A pull is refused only on unpushed work; a prompt shown every
session would be one nobody reads.

**`withoutScheduling` wraps writes, never waiting.** Suppression is a process-wide depth counter, so
anything it spans counts as automatic, a user's edit included: that edit gets no push and no unpushed
mark, and the next pull erases it. Wrap every path that replays rows wholesale (restore, sync import,
a future `version().upgrade()`); unwrapped, a device publishes its whole database racing its own first
pull. `App` suppresses only the SIP/EMI conversions; `AssetService.updateValue` and
`CurrencyService.updateRate` only their final write.

**A write that changes nothing claims nothing.** `isNoOpUpdate` (`RowChanges.ts`) gates the push: a
dialog saved without edits fires the `updating` hooks with no change, and since a push publishes the
whole database, that would make every other device stale and turn its next edit into a conflict.

**A refused sync** is shown as the card at the top of Settings → Sync. That card is the **only** exit: there are no
Push/Pull buttons, so an unanswered conflict syncs nothing, ever. `SettingsContainer` subscribes to
`sync.onStatusChanged` because the push that raises one runs in the background, and `SyncE2E`'s "is the only way out"
test pins the deadlock. The card quotes when the cloud copy was last saved, not its version. Before
the cloud replaces a device (that card, or Connect to Existing), `SettingsContainer` saves a copy to the Mac (`replaced`) when the browser has the
runner's key; when that fails it asks. Without the key nothing is filed: Export Data is the only copy that outlives a wipe, and the
Connect-to-existing form says so.

**Deletions** travel because the snapshot no longer contains the row; nothing records them.

**Settings → Sync stays small:** Key ID, last sync, Disconnect, the setup and link forms, and the
conflict card. There is no auto-sync switch: setup and link store the passphrase, opening the app
pulls and every edit on a linked device is marked and published. An off switch left edits unmarked,
so the next pull erased them; a manual button would only be another way to replace a whole database.
A device that had the switch off holds a key id but no passphrase: `needsRelink` tells Settings to
ask the user to disconnect and connect again.

**Testing.** `SyncE2E.test.ts` drives the real Dexie store (`fake-indexeddb`) and the real client against a fake
backend; it simulates two devices by swapping the store and the local sync state. The client has its own tests, but the
data-losing failures live in the wiring (a hook arming a push, a restore publishing itself), which only this catches.
