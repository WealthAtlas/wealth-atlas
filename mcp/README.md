# Wealth Atlas bridge

Lets a Claude Code session in this repo read and change the data in the open app.

## Connect

1. `pnpm install`, then start Claude Code in the repo root and approve the `wealth-atlas` server.
2. Open the app (`https://wealthatlas.github.io/` or `http://localhost:3000`). Each address has its
   own database.
3. **Settings → Claude**: paste the contents of `mcp/.token`, switch on. On the deployed site Chrome
   asks once to let it reach this computer; allow it.

The tab must stay open. Only one tab and one Claude session at a time.

## Review

`preview_changes` writes nothing; `apply_changes` writes. Claude Code's permission mode decides
whether you are prompted. Allow-list `apply_changes` only if you want writes without a prompt.

## Undo

Before the first write to each newly connected tab the server saves a full backup to `mcp/backups/` (plaintext;
delete old ones). Restore it with **Settings → Backup → Import**. With sync on, the restore reaches
your other devices on your next edit.
