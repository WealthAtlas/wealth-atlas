# Claude bridge

The app has no AI; a Claude Code session reads and writes the open tab over a loopback socket.
`mcp/bridge/` is a relay with no domain logic. `BridgeService` writes only through the services and
validators, all or nothing; preview is the same run rolled back. An asset's value script is read
with saved secret values masked, and written only while the device's "change value scripts" switch is
on (off by default): a script is code with the app's data and the network in reach, and runs as soon
as it is written, so an imported file's text could use one to send secrets out. Of the
settings, only the target allocation and the secret *names* leave, and only the allocation is written.
The backup sent to the relay omits secrets. Currency rates are listed whole (scripts hidden) and written only as closed years' averages (`currencyRates`, merged per currency). An asset's `yearEndValues` merge the same way (the `yearMap` field type; `null` removes a year), and `get_overview`'s `yearEndGaps` lists active assets' missing years. An `insight` is create and delete only: a new one replaces the last on its item and topic, and `by` and `createdAt` are the app's.
A new entity or field is invisible to Claude until it is added to `KINDS` there
and to the field list in `mcp/bridge/tools.js`.

**Module.** An aggregator: `BridgeService` (what Claude may do), `BridgeConnectionService` (the
socket lifecycle, started from `App.tsx`), `BridgeClient` (the wire). It reaches every core feature
through its `index.ts` and the dashboard for summaries. The Claude settings section lives in
`features/settings`. Test: `pnpm vitest run src/features/bridge` and
`pnpm --filter wealth-atlas-mcp test`.
