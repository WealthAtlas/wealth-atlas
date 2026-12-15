# Seasonal Deploy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When the user has a lump to invest, Claude splits it across asset classes using exact trend and peak signals from `get_fund`, tilted within ±10 points of target, and logs the call.

**Architecture:** `summariseFund` in the MCP package gains a `signals` object computed from the NAV history it already fetches. The `wealth-review` skill gains a deploy step that reads those signals, the Nifty P/E from the web and the plan's "Seasonal deploy" rules, then logs each deploy in the plan.

**Tech Stack:** Node ESM, `node:test` (`mcp/` package), mfapi.in, skill markdown.

**Spec:** `docs/superpowers/specs/2026-12-15-seasonal-deploy-design.md`

## Global Constraints

- Tilt band: **±10 percentage points** per asset class from its target, never below 0.
- No new data source beyond mfapi.in and web search; no app code, table or row-shape change.
- Signals are computed by code, never estimated; prices, P/E and events are never quoted from memory.
- No automatic orders; Claude is not a licensed adviser and says so when recommending.
- `mcp/` is its own package: `pnpm --filter wealth-atlas-mcp test`; root lint does not cover it.

## Review Focus

- A fund younger than 10 months: `trend` is null, nothing throws (Task 1 test).
- A month with no NAV at all (gap in history): it is skipped, never counted as zero, and a 3-year window whose start month is missing is skipped (Task 1 test).
- The latest NAV is mid-month: the current month counts with that NAV (Task 1 test, latest point on the 10th).
- Several NAVs in one month: the month's last one is used, not the first (Task 1 test).
- A fund at a new all-time high: `fromPeakPercent` is 0, not -0 (Task 1 test).

---

### Task 1: Signals in `get_fund`

**Files:**
- Modify: `mcp/funds.js` (`summariseFund`)
- Modify: `mcp/server.js` (`get_fund` description)
- Modify: `mcp/README.md` if it lists `get_fund`'s fields
- Test: `mcp/funds.test.js`

**Interfaces:**
- Produces: `summariseFund(fund).signals` with shape
  `{ trend: { average10m: number, percentFromAverage: number, aboveTrend: boolean } | null, fromPeakPercent: number, rolling3yPositivePercent: number | null }`.
  Percent values go through the existing `percent()` (two decimals).

Month-end series (used by `trend` and `rolling3yPositivePercent`): from the sorted `navs`, keep the last NAV of each calendar month (UTC), keyed `year * 12 + month`. Months with no NAV are absent.
- `trend`: the last 10 keys present in the series (the current month included); null if fewer than 10. `average10m` = their mean (unrounded); `percentFromAverage` = `percent(latest.nav / average10m - 1)`; `aboveTrend` = `latest.nav > average10m`.
- `fromPeakPercent`: `percent(latest.nav / max(all navs) - 1)`, normalised so a new high gives `0`.
- `rolling3yPositivePercent`: for every key `k` with `k - 36` present, a window; positive when `nav[k] > nav[k-36]`. Null with fewer than 12 windows; else `percent(positive / windows)`.

Test helper: `monthly(startMonth, navs)` takes `navs` oldest first and returns newest-first points (as mfapi sends them) on the 28th of consecutive months from `startMonth` (`'YYYY-MM'`), one NAV a month.

- [ ] **Step 1: Write the failing tests**

```js
test('trend averages the last NAV of each of the last 10 months', () => {
  // 12 months, 100..111; an earlier, higher NAV in the second-to-last month must be ignored.
  const data = [...monthly('2025-12', [100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111])];
  data.splice(1, 0, point('2026-10-05', 500)); // same month as 110, earlier date
  const { trend } = summariseFund({ meta, data }).signals;
  assert.equal(trend.average10m, 106.5);
  assert.equal(trend.percentFromAverage, 4.23);
  assert.equal(trend.aboveTrend, true);
});

test('trend counts the current month by its latest NAV, mid-month', () => {
  const data = [point('2027-01-10', 90), ...monthly('2026-03', [100, 100, 100, 100, 100, 100, 100, 100, 100, 100])];
  const { trend } = summariseFund({ meta, data }).signals;
  assert.equal(trend.average10m, 99); // nine 100s + 90
  assert.equal(trend.aboveTrend, false);
});

test('trend is null under 10 months', () => {
  const data = monthly('2026-03', [100, 101, 102, 103, 104, 105, 106, 107, 108]);
  assert.equal(summariseFund({ meta, data }).signals.trend, null);
});

test('from peak is the fall from the all-time high, 0 at a new high', () => {
  assert.equal(summariseFund({ meta, data: monthly('2026-01', [100, 120, 90]) }).signals.fromPeakPercent, -25);
  assert.ok(Object.is(summariseFund({ meta, data: monthly('2026-01', [100, 90, 130]) }).signals.fromPeakPercent, 0));
});

test('rolling 3-year: share of windows with a gain', () => {
  // Months 0..48: 100 for 0..35, 110 for 36..42 (7 gains), 90 for 43..48 (6 losses).
  const navs = [...Array(36).fill(100), ...Array(7).fill(110), ...Array(6).fill(90)];
  assert.equal(summariseFund({ meta, data: monthly('2022-01', navs) }).signals.rolling3yPositivePercent, 53.85);
});

test('rolling 3-year is null under 12 windows, and skips a missing start month', () => {
  const eleven = monthly('2022-01', Array.from({ length: 47 }, (_, i) => 100 + i)); // 11 windows
  assert.equal(summariseFund({ meta, data: eleven }).signals.rolling3yPositivePercent, null);
  const gap = monthly('2022-01', Array.from({ length: 49 }, (_, i) => 100 + i)); // 13 windows
  gap.splice(36, 1); // drop month 12 (newest-first index 48 - 12): window ending month 48 loses its start
  assert.equal(summariseFund({ meta, data: gap }).signals.rolling3yPositivePercent, 100); // 12 windows (36..47)
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter wealth-atlas-mcp test`
Expected: the new tests FAIL (`signals` is undefined); the existing two pass.

- [ ] **Step 3: Implement `signals` in `summariseFund`**

Follow the definitions above. Keep `summariseFund`'s other fields unchanged.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --filter wealth-atlas-mcp test`
Expected: all PASS.

- [ ] **Step 5: Check against live data**

Run: `cd mcp && node -e "import('./funds.js').then(f => Promise.all([120716, 119788, 148381, 143269].map(f.getFund))).then(r => console.log(JSON.stringify(r.map(x => [x.name, x.signals]), null, 1)))"`
Expected: four funds, each with a non-null `trend` and `rolling3yPositivePercent`, `fromPeakPercent` ≤ 0; the liquid fund near 0 from peak and 100% positive.

- [ ] **Step 6: Update the `get_fund` description**

In `mcp/server.js`, append to the description: the `signals` fields in one sentence (10-month trend average and the latest NAV's percent from it, percent below the all-time high, share of 3-year windows with a gain). Same in `mcp/README.md` if it lists the fields.

- [ ] **Step 7: Commit**

```bash
git add mcp/funds.js mcp/funds.test.js mcp/server.js mcp/README.md
git commit -m "Add trend, peak and rolling 3-year signals to get_fund"
```

### Task 2: The deploy step in `wealth-review`

**Files:**
- Modify: `.claude/skills/wealth-review/SKILL.md` (the working tree's uncommitted edit is in `wealth-import`; leave it out of these commits)

**Interfaces:**
- Consumes: `get_fund(...).signals` from Task 1; `get_overview`'s `plan` and drift; `wealth-record`'s plan rule (step 4: `create` kind `plan` with full `text` and a `note`, `preview_changes` first).

- [ ] **Step 1: Add a step after step 6, "I have ₹X to invest" (the seasonal deploy)**

It must say, in the skill's terse numbered style:
1. If the plan has no "Seasonal deploy" section, propose one first through `wealth-record`'s plan rule: the band (±10 points) and one proxy fund (scheme code) per target category. Defaults: Nifty 50 → 120716, gold → 119788, US → 148381, liquid/debt → 143269. Ask for any category without one.
2. Ask whether any of the amount may be needed within two years; that part goes to liquid/debt, untilted.
3. Plain split: close the target gaps as in step 6.
4. For each class, `get_fund` its proxy; for equity, search the web for the Nifty P/E and its historical range, and cite it.
5. Tilt each target, total within ±10 points, never below 0: below trend −5; equity P/E in the top fifth of its history −5; a one-line macro thesis ±5. Removed weight goes to classes above trend, else liquid/debt. Split the lump to close gaps against the tilted targets; choose funds as in step 5.
6. Present the recommendation first, then a table per class (target, trend, from peak, rolling 3-year, P/E where equity, tilt and reason), the tilted and the plain split, and the not-a-licensed-adviser line.
7. Once the user decides, append the deploy to the plan's "Deploy log" through `wealth-record`'s plan rule: date, amount, signals, tilted split, plain split, macro thesis.

- [ ] **Step 2: Renumber the later steps and fix references**

Old steps 7 and 8 become 8 and 9; check the file for "step N" references.

- [ ] **Step 3: Verify by reading**

Run: `sed -n 1,80p .claude/skills/wealth-review/SKILL.md`
Expected: numbered steps run 1–9 with no gaps; the new step names `get_fund`'s `signals` fields exactly as Task 1 produced them.

- [ ] **Step 4: Commit**

```bash
git add .claude/skills/wealth-review/SKILL.md
git commit -m "Add the seasonal deploy step to wealth-review"
```
