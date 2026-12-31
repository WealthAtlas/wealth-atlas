# Investment plan

One markdown document (`/plan`): the user's current strategy, rules and open questions. It replaced
the dated decision journal, which was never used. Claude reads it in `get_overview` and rewrites it
over the bridge.

**Append-only.** Every save is a new `plans` row with a `note` (what changed and why); the highest id
is the plan. Nothing edits or deletes a version, in the app or over the bridge, so the history reads
what the plan said then. A save whose text matches the current plan (ends trimmed) is refused.

**Size.** Every version is synced whole. If the snapshot nears its 400 KB limit, prune old versions
or store diffs (the `shortcut:` in `PlanService`).

**Review rules.** A section with this heading steers "Review with Claude" on the assets list (`PlanService.reviewRules`, handed to `wealth`
by the router). Portfolio insights, such as where new money goes, are shown on this page.

**Module.** One flat folder: entity + `validatePlanVersion` (`PlanVersion.ts`), repository,
service, container, page. `index.ts` is the public API (router, bridge, `database.ts` types). It
imports no other feature. Test: `pnpm vitest run src/features/plan`.
