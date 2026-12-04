# Claude bridge: MCP server and skills for Wealth Atlas

## Intent

The in-app AI was removed. In its place, a Claude Code session opened in this repo can ask about the
user's money, import statements and website exports, add and correct records, export data, and give
fund or stock suggestions that take past decisions into account.

## Goals

- Read and write the browser's IndexedDB, the one source of truth, through the running app.
- Work with or without cloud sync.
- Nothing is written until the user approves it in the app.

## Non-goals

- Working while the app is closed.
- Any AI inside the app, or market/news data feeds in the app (Claude Code searches the web itself).
- Editing sync, backup, currency configuration or value scripts from Claude.
- Redesigning the decision journal (expiry, superseding). That is the next design after this one.

## Anti-goals

- A change reaching the database without the user having seen it.
- Another web page being able to talk to the bridge.
- A second implementation of calculations or validation outside `src/domain`.

## Approaches

| Approach | Trade-off |
|---|---|
| **Bridge to the open app (chosen)** | Live, real services and validation, real approval screen. App must be open. |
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
- The server accepts a socket only with the right token and an allowed `Origin`
  (`http://localhost:3000` plus origins listed in `.mcp.json`). One tab at a time; the newest wins.

### Tools

| Tool | Does |
|---|---|
| `get_overview` | Net worth, allocation and drift, loans, goals, upcoming instalments, currencies without a rate |
| `list_records` | Rows of one kind (assets, transactions, SIPs, expenses, loans, EMIs, payments, goals, decisions), filtered by date or parent, with computed figures where a service provides them |
| `propose_changes` | A batch of create / update / delete operations. Returns validation issues, or a proposal id |
| `get_proposal` | pending / applied / rejected / failed, with the reason |

Export needs no tool: Claude writes what `list_records` returns to a file.

Figures follow the app's rules: expenses per currency, never converted.

### Proposals

- Checked with the validators in `src/domain/validation/` before they are shown. An invalid batch is
  returned to Claude and never reaches the user.
- The app shows a review dialog: counts, each row, old and new values on updates, deletes marked in
  red (with what cascades), and likely duplicates (same date, amount and currency) flagged.
- **Apply** writes the whole batch through the services in one transaction; **Reject** discards it.
  Applied writes count as the user's own edits, so sync publishes them if it is on.
- One pending proposal at a time, held in memory. Reload or disconnect discards it.
- A row changed since the proposal was made fails the apply, rather than being overwritten.
- Value scripts never run inside the apply transaction; new assets are refreshed afterwards.

### Safety

- The `script` field of assets and currencies is executable code: it is neither writable through the
  bridge nor returned by it.
- Statement files are untrusted input; the review dialog is the guard.
- What Claude reads leaves the device for Anthropic. The Settings screen says so.

### Skills (`.claude/skills/`)

- `wealth-import`: read a statement or website export, map it to operations, check for existing
  rows, propose.
- `wealth-review`: portfolio questions and fund/stock suggestions. Reads overview and decision journal
  first, searches the web for current market facts, says it is not licensed advice, and offers to
  record the decision.
- `wealth-record`: add or correct expenses, holdings, payments and decisions from plain language.

## Builder's calls (check these)

- Both `localhost:3000` and the deployed site are supported through the origin list. They hold
  separate databases. Chrome may require a local-network permission on the deployed site: **verify
  this first**; if it blocks, localhost is the supported address.
- Deletes are allowed, behind the same review.
- Port, message format and token file location.

## Verification

Unit tests for the domain side: proposal validation, apply atomicity, stale-row refusal, duplicate
flagging, script fields refused. A server test for token and origin rejection. One manual end-to-end
run: connect, ask a question, import a small statement, approve it.
