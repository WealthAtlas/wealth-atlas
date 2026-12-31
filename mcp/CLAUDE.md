# wealth-atlas-mcp (Claude's tools)

Loaded when working in `mcp/`. A pnpm workspace package, plain ES modules, no build step. Claude Code
starts `server.js` from `.mcp.json`; how the user connects it is in `README.md`.

```bash
pnpm --filter wealth-atlas-mcp test
pnpm --filter wealth-atlas-mcp backtest [category...]   # would ranking funds on past returns have worked?
```

## Modules

One folder per subject. Its `tools.js` exports one `register…Tools(server)`: names, descriptions and
input shapes only. The work is in the files beside it, with their tests.

| Folder | Tools | Needs |
|---|---|---|
| `bridge/` | `get_overview`, `list_records`, `preview_changes`, `apply_changes` | the open app tab, over `relay.js` |
| `funds/` | `search_funds`, `get_fund`, `fund_overlap` | mfapi.in |
| `market/` | `get_market_facts` | Yahoo Finance, through `yahoo-finance2` |
| `review/` | `split_new_money` | the app's `NewMoneySplit.ts`, which Node runs as it is: types only in it |

`server.js` only wires: pairing token, relay, backups, then each `register…Tools`. `tool.js` holds what
every tool shares. Modules never import one another.

`funds/screen.js` also ranks funds. Only `backtest.js` uses that: the ranking failed its test, so no tool
offers it (`docs/investment-review-tests.md`).

## Adding to it

- **A tool on an existing subject:** its function and test in that folder, registered in its `tools.js`.
- **A new subject:** a new folder with a `tools.js`, one line in `server.js`, the module in
  `server.test.js`, a row above.
- **A second MCP server:** only when something must run without this one, such as fund data in another
  project. Add an entry file that registers the modules it needs, and its entry in `.mcp.json`. A tool's
  full name holds its server's name, so moving one changes `mcp__wealth-atlas__…` wherever it is
  allow-listed. Never register `bridge/` in two servers: they would fight over one port and one tab.

## Rules

- `bridge/` has no domain logic: the app validates and computes (`src/features/bridge/CLAUDE.md`).
- `apply_changes` is the only tool that writes. Every other one is `readOnly`; a test checks it.
- Only public fund codes and names go to outside services, never the user's data.
- stdout carries the protocol: log with `console.error`.
- Fund histories have gaps and changes of unit (10 to 1000): run `isClean` before computing a return.
- Yahoo is not an official API: skills must work without it, and `market/facts.js` lists its traps (upside-down P/E, pence,
  Indian ETFs called stocks). Its size of Indian funds is wrong, so no tool gives one.
- `.token`, `backups/` and `cache/` are private or throwaway, and git-ignored.
- A tool added, renamed or removed changes the table above and the skills that call it
  (`.claude/skills/`) in the same commit.
