# Sync

The remote is one opaque encrypted blob behind a version counter the **server** assigns. It cannot
merge, because it cannot decrypt, so every sync replaces a whole database one way or the other and
every operation is a potential deletion of one. The client is the only place that can catch it.
Row-level merging (per-row uids, tombstones, lineage) was tried and removed: its failures were
silent, and two devices editing one record at once is rare enough for one person to be a question
the user answers, with both copies intact. These rules are the whole design:

- **A push may only overwrite the exact version it was based on.** `decidePush` reads the remote
  version (`/version`) and writes only if it *equals* `lastRemoteVersion`. A remote version *below*
  the base means the blob it names is gone (a recreated key, a reset backend), so it is a conflict
  too, as is an unknown base. Every write publishes: the `AutoSyncService` hooks schedule a
  debounced `SyncService.push()`, which lands or records a conflict and stops.
- **The write itself is conditional.** Between the read and the PUT two devices can both pass
  `decidePush`, so every push sends `expectedVersion` and the backend (`sync/`) refuses a mismatch
  with **409**, which `pushSnapshot` turns into the same `SyncConflictError`. A forced push (the user
  kept this device in a conflict) sends the version it just read. The pre-flight check stays in
  front, to settle a stale device before encrypting and uploading.
- **An edit during a push stays unpushed.** `pushSnapshot` clears `pendingChangeSince` only if
  `getChangeCount()` has not moved since it read the snapshot.
- **The device pulls before it does anything else.** `App` runs `SyncService.autoSync()` before the
  SIP/EMI conversions and `updateValues()`, because both write and converting against a stale
  database creates rows the cloud holds under other ids. The 5-minute poll keeps a long-open tab
  current. `decidePull` refuses only on `pendingChangeSince`, work the cloud has never seen; a
  prompt shown every session would be one nobody reads.
- **The refusal is the whole safeguard.** No recovery copy is filed before a wipe; the user is asked.
  Export Data in Settings is the only copy that outlives one, and the Connect-to-existing form says so.
- **Pull and push never interleave.** `runExclusive` serialises every remote operation (the poll
  fires on a timer, `visibilitychange` and `online`, inside the 2 s push debounce). `importSnapshot`
  runs under `withoutScheduling`, or `bulkPut`'s hooks would arm a push of what was just imported
  and mark the device as holding unpushed work.

**`withoutScheduling` wraps writes, never waiting.** Suppression is a process-wide depth counter, so
anything it spans counts as automatic, a user's edit included: that edit gets no push and no unpushed
mark, and the next pull erases it. Wrap every path that replays rows wholesale (restore, sync import,
a future `version().upgrade()`); unwrapped, a device publishes its whole database racing its own first
pull. `App` suppresses only the SIP/EMI conversions; `AssetService.updateValue` and
`CurrencyService.updateRate` only their final write.

**A write that changes nothing claims nothing.** `isNoOpUpdate` (`RowChanges.ts`) gates the push: a
dialog saved without edits fires the `updating` hooks with no change, and since a push publishes the
whole database, that would make every other device stale and turn its next edit into a conflict.

**A refused sync** is a `SyncConflictError` plus a persisted `SyncConflict`, shown as the card at the
top of Settings → Sync. That card is the **only** exit: there are no Push/Pull buttons, so an
unanswered conflict syncs nothing, ever. `SettingsContainer` subscribes to `onSyncConflictChanged`
because the push that raises one runs in the background, and `SyncE2E`'s "is the only way out" test
pins the deadlock. `resolveConflict` is the user's choice between two copies; the app never merges.
The card quotes when the cloud copy was last saved (`updatedAt`), not its version; a push conflict
fetches it best-effort, so a failed GET never stops the conflict being raised.

**Size.** One DynamoDB item (400 KB) holds a snapshot, so the plaintext is gzipped before encryption
(`meta.compression`; blobs without it still read). `sealSnapshot` refuses an oversize payload before
any write and persists it (`getSyncTooLarge`) for Settings to show.

**Deletions** travel because the snapshot no longer contains the row; nothing records them.
**A newer snapshot** than this build is refused (`requireReadableSnapshot`); an older one is read.

**The accepted limit:** two devices editing at once still lose one side to whichever copy the user
keeps, with no recovery copy behind it. The conditional write removed only the *silent* version.

**Settings → Sync stays small:** Key ID, last sync, Disconnect, the setup and link forms, and the
conflict card. There is no auto-sync switch: setup and link store the passphrase, opening the app
pulls and every edit on a linked device is marked and published. An off switch left edits unmarked,
so the next pull erased them; a manual button would only be another way to replace a whole database.
A device that had the switch off holds a key id but no passphrase: `needsRelink` tells Settings to
ask the user to disconnect and connect again.

**Testing.** `SyncE2E.test.ts` drives the real Dexie store (`fake-indexeddb`) and the real
`SyncService` against a fake backend; it simulates two devices by swapping the store and the local
sync state. The decision functions are unit-tested in `conflict.test.ts`, but the data-losing
failures live in the wiring (a hook arming a push, a restore publishing itself), which only this
catches.
