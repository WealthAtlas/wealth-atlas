# Investment Review Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Claude reviews the user's investments, asked in any words, from their goals and an even spread, with research agents and a challenger.

**Architecture:** Pure calculations in `mcp/`, exposed as read-only tools in `mcp/server.js`. The rules' numbers live in the user's plan text, the review itself in the `wealth-review` skill.

**Tech Stack:** Node (ES modules), `node --test`, zod. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-29-monthly-review-design.md`

## Global Constraints

- Nothing about the user's own plan in code or skill text: goals and the plan's "Review rules" decide.
- Agents never get balances, amounts or account names.
- Only public fund codes leave the machine. No app, screen, table or row-shape change.

## Review Focus

- No goals, or a goal with nothing allocated (Task 2: say so, don't guess).
- An amount smaller than the goal gaps: all of it goes to the nearest (Task 1).
- Rounding: the parts add up to the amount exactly (Task 1).
- An asset allocated over 100% across goals: flagged (Task 2).
- A tiny extra asset class must not take all new money: only mapped groups count (Task 2).

---

Done: past-date tests of the fund ranking and the trend tilt (both dropped), `fund_overlap`.

### Task 1: `split_new_money`

**Files:** Create `mcp/review/split.js`, `mcp/review/split.test.js`. Register in `mcp/review/tools.js`.

**Interfaces (produces):** `splitNewMoney({amount, goalGaps: {name, gap}[], groups: {name, value}[]}): {goals: {name, amount}[], groups: {name, amount}[]}`, whole currency units.

- [x] Failing tests: `amount 100, gaps [30, 20], groups [0, 0]` gives goals `[30, 20]`, groups `[25, 25]`; `amount 10, gaps [30]` gives `[10]` and nothing to groups; `amount 100, groups [500, 100, 150]` gives `[0, 75, 25]`; `amount 100, three equal groups` adds up to exactly 100; no groups, a negative or a non-number throws.
- [x] Implement, register the tool, tests pass.

### Task 2: The skill

**Files:** Modify `.claude/skills/wealth-review/SKILL.md`.

- [x] Replace steps 6 and 7 with the spec's rules and review; widen the description by meaning; write the researcher and challenger briefs.
- [x] Try: "review my investments", an amount, "should I get out of anything?", one narrow question, no goals, a goal moved from 2035 to 2028.

### Task 3: With the user

- [ ] Check the dashboard with no percentages. Preview, then clear them and replace the plan's section.
- [ ] One real review.
