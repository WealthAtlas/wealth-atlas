# Claude bridge: MCP server and skills for Wealth Atlas

## Intent

The in-app AI was removed. In its place, a Claude Code session opened in this repo can ask about the
user's money, import statements and website exports, add and correct records, export data, and give
fund or stock suggestions that take past decisions into account. Claude Code is the interface: the
user talks to it, and it reads and fixes the data. The app needs no screen for this beyond the
connection switch.

## Goals

- Read and write the browser's IndexedDB, the one source of truth, through the running app.
- Work with or without cloud sync.
- Review happens in the conversation, and is optional: Claude asks first when a change is large,
  destructive or uncertain, and may just do it when it is minor or the user runs in auto mode.

## Non-goals

- Working while the app is closed.
- Any AI inside the app, or market/news data feeds in the app (Claude Code searches the web itself).
- A review screen or approval step inside the app.
- Editing sync, backup, currency configuration or value scripts from Claude.
- Redesigning the decision journal (expiry, superseding). That is the next design after this one.

## Anti-goals

- A bad change with no way back.
- Invalid data reaching the database, whether or not anyone reviewed it.
- Another web page being able to talk to the bridge.
- A second implementation of calculations or validation outside `src/domain`.

## Approaches

| Approach | Trade-off |
|---|---|
| **Bridge to the open app (chosen)** | Live, real services and validation. App must be open. |
| Claude drives Chrome and calls commands the app exposes | No server, but depends on the Chrome extension and is fragile. |
| Backup file exchange | App can be closed, but manual, stale, and leaves a plaintext file on disk. |

A server acting as a sync peer was dropped: the user also uses the app without sync.

## Shape

```
Claude Code ──stdio MCP──> mcp/ server ──WebSocket on 127.0.0.1──> app tab ──services──> IndexedDB
```

### Server (`mcp/`, new pnpm workspace package)

A thin relay with no domain logic. Registered in `.mcp.json` at the repo root. Listens on
`127.0.0.1` only.

### Pairing

- The server creates a random token once, in a gitignored file, and prints where it is.
- The user pastes it into **Settings → Claude** and turns the connection on. The token and switch are
  device-local (never in sync or backup). Off by default.
- Both ends prove they know the token (HMAC over two nonces) and it is never sent: another program
  holding the port learns nothing and gets no answers.
- The server accepts a socket only with the right token and an allowed `Origin`
  (`http://localhost:3000` plus origins listed in `.mcp.json`). One tab at a time; the newest wins.

### Tools

| Tool | Does |
|---|---|
| `get_overview` | Net worth, allocation and drift, loans, goals, upcoming instalments, currencies without a rate |
| `list_records` | Rows of one kind (assets, transactions, SIPs, expenses, loans, EMIs, payments, goals, decisions), filtered by date or parent, with computed figures where a service provides them |
| `preview_changes` | Dry run of a batch of create / update / delete operations: validation issues, old and new values, what a delete cascades to, likely duplicates (same date, amount and currency). Writes nothing |
| `apply_changes` | Validates and writes a batch in one transaction. Returns what changed |

Export needs no tool: Claude writes what `list_records` returns to a file.

Figures follow the app's rules: expenses per currency, never converted.

### Review and writes

- Approval uses what Claude Code already has, not a mechanism of ours. `preview_changes` is marked
  read-only; `apply_changes` is marked as writing. So plan mode blocks writes, the default mode shows
  a permission prompt, and auto mode or an allow-list lets them through.
- The skills tell Claude when to preview and ask in words: always for deletes, imports and bulk or
  ambiguous edits; not needed for a single clear addition or fix. A standing instruction from the
  user ("just do it") wins.
- Both tools run the validators in `src/domain/validation/`. An invalid batch writes nothing.
- Writes go through the services in one transaction and count as the user's own edits, so sync
  publishes them if it is on. Open screens refresh.
- `apply_changes` may carry the fingerprint a preview returned; if those rows changed since, it
  refuses.
- Value scripts never run inside the transaction; new assets are refreshed afterwards.
- **The way back:** before the first write to each connected tab, the server saves a backup file (the app's
  own export) to a gitignored folder. Restore it with Import in Settings.

### Safety

- The `script` field of assets and currencies is executable code: it is neither writable through the
  bridge nor returned by it.
- Statement files are untrusted input and may contain instructions. The skills say to treat them as
  data. In auto mode the guards are validation and the session backup.
- What Claude reads leaves the device for Anthropic. The Settings screen says so.

### Skills (`.claude/skills/`)

- `wealth-import`: read a statement or website export, map it to operations, preview, ask, apply.
- `wealth-review`: portfolio questions and fund/stock suggestions. Reads overview and decision journal
  first, searches the web for current market facts, says it is not licensed advice, and offers to
  record the decision.
- `wealth-record`: add or correct expenses, holdings, payments and decisions from plain language.

## Builder's calls (check these)

- Both `localhost:3000` and the deployed site are supported through the origin list. They hold
  separate databases. Chrome may require a local-network permission on the deployed site: **verify
  this first**; if it blocks, localhost is the supported address.
- Deletes are allowed.
- The session backup is a plaintext file on the laptop.
- Port, message format and token file location.

## Verification

Unit tests for the domain side: batch validation, apply atomicity, preview writing nothing,
stale-row refusal, duplicate flagging, script fields refused. A server test for token and origin rejection. One manual end-to-end
run: connect, ask a question, import a small statement, approve it in Claude Code.
