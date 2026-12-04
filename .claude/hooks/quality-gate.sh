#!/usr/bin/env bash
# Stop hook: before Claude finishes, type-check, lint and run the tests touched by
# uncommitted src/ changes. Exit 2 sends the failures back so Claude fixes them.
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}" || exit 0

# Already continuing because of this hook: one forced fix attempt, never a loop.
grep -q '"stop_hook_active": *true' && exit 0

# Nothing changed under src/ (tracked or new): nothing to check.
[ -z "$(git status --porcelain -- src)" ] && exit 0

if ! out=$({ pnpm -s type-check && pnpm -s lint && pnpm -s test:changed; } 2>&1); then
  echo "Quality gate failed (type-check, lint or test:changed). Fix before stopping:" >&2
  echo "$out" | tail -60 >&2
  exit 2
fi
exit 0
