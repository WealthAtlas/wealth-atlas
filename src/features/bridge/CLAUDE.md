# Claude bridge

The app has no AI; a Claude Code session reads and writes the open tab over a loopback socket.
`mcp/` is a relay with no domain logic. `BridgeService` writes only through the services and
validators, all or nothing; preview is the same run rolled back. Value scripts are never read or
written over it, and of the settings only the target allocation is. Currency rates are listed whole (scripts hidden) and written only as closed years' averages (`currencyRates`, merged per currency). An asset's `yearEndValues` merge the same way (the `yearMap` field type; `null` removes a year), and `get_overview`'s `yearEndGaps` lists active assets' missing years. A new entity or field is invisible to Claude until it is added to `KINDS` there
and to the field list in `mcp/server.js`.

**Module.** An aggregator: `BridgeService` (what Claude may do), `BridgeConnectionService` (the
socket lifecycle, started from `App.tsx`), `BridgeClient` (the wire). It reaches every core feature
through its `index.ts` and the dashboard for summaries. The Claude settings section lives in
`features/settings`. Test: `pnpm vitest run src/features/bridge` and
`pnpm --filter wealth-atlas-mcp test`.
