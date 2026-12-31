# How Claude works with the app

The app has no AI and no server of its own. Claude Code runs on the user's computer: in a terminal it reaches the data through the open
tab, and for a question on a holding, goal or loan, or a review of the investments, the app runs it through the runner and shows the answer (`insights.md`).

```mermaid
flowchart LR
    side["Sidebar: Claude in terminal"] -->|"command"| runner["wealth-runner: its own repo"]
    ask["Ask Claude on an asset, goal or loan; Review with Claude on the assets"] -->|"command + question"| runner -->|"web search only"| cli["Claude CLI"]
    runner -->|"opens a terminal"| claude["Claude Code"]
    claude -->|"skills say what to do"| mcp["mcp/server.js"]
    mcp <-->|"bridge: loopback socket"| tab["the open tab: BridgeService"]
    mcp --> mfapi["mfapi.in: Indian fund NAVs"]
    mcp --> yahoo["Yahoo: costs, valuation, holdings"]
```

| Part | Where | Rules in |
|---|---|---|
| "Claude in terminal", with no task: for what no page asks | `openClaude` in `src/platform/Claude.ts` | |
| "Review with Claude" | `src/features/wealth/ReviewCheck.ts` | `insights.md` |
| "Ask Claude" on a holding, goal or loan | `src/platform/ClaudeCheck.ts` | `insights.md` |
| What Claude may read and write | `src/features/bridge/` | `src/features/bridge/CLAUDE.md` |
| The tools | `mcp/` | `mcp/CLAUDE.md` |
| What Claude does with them | `.claude/skills/` | each `SKILL.md` |

## Decisions

- **Yahoo is read by `mcp/`, never by the app.** Its price address sends no CORS header, so a browser can't read it, and its figures need a
  session token (checked 2026-12-30). A proxy in the sync backend would tie the app to an API that isn't official.
- **What Claude finds is shown on the item as an insight** (`insights.md`): dated text with sources, which changes no figure. Market
  figures are not stored as data: they are context for a review and change no amount in it. P/E as a rule is
  untested (`investment-review-tests.md`).
- **Indicators depend on the type.** Funds and ETFs have cost, valuation and holdings; stocks have ratios; an Indian ETF has a P/E at
  best. Gold, crypto, property and deposits have none, and are judged by share, rate and maturity from the app's own data.
- **A review is shown on the assets, not in a chat** (the user's choice, 2026-12-31). It asks only for the new money, changes no record and
  writes nothing in the plan. To discuss it or to record what was decided, use Claude Code in a terminal.

## What leaves the computer

What Claude reads goes to Anthropic; "Ask Claude" sends a holding's name, ISIN and class, a goal's name, currency and date, or a loan's name, currency and years left. "Review with Claude" sends the names, ISINs and classes of all assets, and the "Review rules" of the plan. Outside services get only public fund codes, ISINs, symbols and names.
