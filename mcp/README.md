# Wealth Atlas bridge

Lets a Claude Code session in this repo read and change the data in the open app.

## Connect

1. `pnpm install`, then start Claude Code in the repo root and approve the `wealth-atlas` server.
2. Open the app (`https://wealthatlas.github.io/wealth-atlas/` or `http://localhost:3000`). Each address has its
   own database.
3. **Settings → Claude**: paste the contents of `mcp/.token`, switch on. On the deployed site Chrome
   asks once to let it reach this computer; allow it.

The tab must stay open. Only one tab and one Claude session at a time.

The Plan page's **Review with Claude** opens a session for you, once `wealth-runner` (its own repo) is
installed.

## Review

`preview_changes` writes nothing; `apply_changes` writes. Claude Code's permission mode decides
whether you are prompted. Allow-list `apply_changes` only if you want writes without a prompt.

## Fund data

`search_funds` and `get_fund` read Indian mutual fund NAVs from [mfapi.in](https://www.mfapi.in/)
(free, no key) and need no app tab. `get_fund` reports trailing returns, 5-year max drawdown and timing
signals (10-month trend, distance from the all-time high, share of 3-year windows with a gain);
expense ratio, AUM and holdings are not in that data. `fund_overlap` compares how funds moved.
`split_new_money` divides an amount between goals due soon and the smallest growth groups.

`get_market_facts` reads expense ratio, P/E, P/B, top holdings and sectors of funds and ETFs, and the main ratios
of stocks, from Yahoo Finance by ISIN or symbol (free, no key, not an official API). It gives no fund size.

`pnpm --filter wealth-atlas-mcp backtest` tests whether ranking funds on past returns would have picked better
ones. It mostly would not (2026-12-29), so no tool offers a ranking. Downloads are kept for the day in
`mcp/cache/`.

## Undo

Before the first write to each newly connected tab the server saves a full backup to `mcp/backups/` (plaintext;
delete old ones). Restore it with **Settings → Backup → Import**. With sync on, the restore reaches
your other devices on your next edit.
