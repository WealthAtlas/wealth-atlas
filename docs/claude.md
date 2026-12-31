# How Claude works with the app

The app has no AI and no server of its own. Claude Code runs on the user's computer and reaches the data through the open tab.

```mermaid
flowchart LR
    plan["Plan page: Review with Claude"] -->|"task name"| runner["wealth-runner: its own repo"]
    runner -->|"opens a terminal on /wealth-review"| claude["Claude Code"]
    claude -->|"skills say what to do"| mcp["mcp/server.js"]
    mcp <-->|"bridge: loopback socket"| tab["the open tab: BridgeService"]
    mcp --> mfapi["mfapi.in: Indian fund NAVs"]
    mcp --> yahoo["Yahoo: costs, valuation, holdings"]
```

| Part | Where | Rules in |
|---|---|---|
| The button | `src/features/plan/openReview.ts` | `src/features/plan/CLAUDE.md` |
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
- **A review is a conversation, not a button that writes a result.** It needs the user's answers and decisions, so the button opens
  Claude Code. What was decided is saved in the plan's "Latest review", and each verdict as an insight
  on its holding; both sync to the phone.

## What leaves the computer

What Claude reads goes to Anthropic. Outside services get only public fund codes, ISINs, symbols and names.
