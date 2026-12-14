# Claude bridge

The app has no AI; a Claude Code session reads and writes the open tab over a loopback socket.
`mcp/` is a relay with no domain logic. `BridgeService` writes only through the services and
validators, all or nothing; preview is the same run rolled back. An asset's value script is read
(`list` only, saved secret values masked) and never written: a script is code with the app's data and
the network in reach, so writing one would let an imported file's text send secrets out. Of the
settings, only the target allocation and the secret *names* leave, and only the allocation is written.
The backup sent to the relay omits secrets. Currency rates are listed whole (scripts hidden) and written only as closed years' averages (`currencyRates`, merged per currency). An asset's `yearEndValues` merge the same way (the `yearMap` field type; `null` removes a year), and `get_overview`'s `yearEndGaps` lists active assets' missing years. A new entity or field is invisible to Claude until it is added to `KINDS` there
and to the field list in `mcp/server.js`.

**Module.** An aggregator: `BridgeService` (what Claude may do), `BridgeConnectionService` (the
socket lifecycle, started from `App.tsx`), `BridgeClient` (the wire). It reaches every core feature
through its `index.ts` and the dashboard for summaries. The Claude settings section lives in
`features/settings`. Test: `pnpm vitest run src/features/bridge` and
`pnpm --filter wealth-atlas-mcp test`.
