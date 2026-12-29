# Seasonal deploy: where should this lump go?

> Superseded by `2026-12-29-monthly-review-design.md`: the trend tilt did not help on past dates.

## Intent

The user is a seasonal investor: income and expenses vary, so money to invest arrives as irregular
lumps. The money is long-term. They can't choose *when* cash arrives, only *what* it buys, so each
lump should go where the data says the odds are best, by a repeatable rule rather than mood, and
with every call logged so its worth can be judged later.

## Goals

- When the user says "I have ₹X to invest", Claude produces a split across asset classes and funds,
  with each signal behind it shown.
- Timing views (valuation, trend, macro events such as war or an AI boom) may tilt the split, but
  only within **±10 percentage points** of each asset class's target (the user's choice: medium).
- Trend and peak signals are computed by tested code, never estimated by Claude.
- Each deploy is logged with the signals, the tilted split and the plain target split it replaced.

## Non-goals

- No stock picks: stock trades go through smallcase.
- No app screen, no new table or row shape, no new data source beyond mfapi.in and web search.
- No automatic orders; the user places them.
- No scorecard of the tilted versus plain split yet. The log makes one possible later.

## Anti-goals

- A tilt beyond the band, or money parked in cash indefinitely "waiting for a dip".
- Prices, P/E or events quoted from memory.
- Signals that come out differently each time for the same data.

## Approaches

- **A. Skill text only:** Claude estimates trend and peak from `get_fund`'s summary. Rejected:
  estimated signals for money.
- **B. Skill + exact signals in `get_fund` (chosen):** code computes the signals from the NAV
  history it already fetches; the band and proxies live in the plan text; Claude judges only macro.
- **C. Deploy screen in the app:** rejected for now. Much larger, and macro still needs Claude. Can
  follow if the user wants signals on the phone.

## Design

### 1. Signals in `get_fund` (`mcp/funds.js`, `summariseFund`)

Add a `signals` object, all from the NAV history already fetched:

- `trend`: the mean of the last NAV of each of the 10 most recent calendar months (the current month
  counts with its latest NAV), the latest NAV's percent above or below it, and `aboveTrend`.
  Null with under 10 months of history.
- `fromPeakPercent`: latest NAV against the highest NAV in the whole history (0 at a new high).
- `rolling3yPositivePercent`: of all 3-year windows ending at each month-end, the share with a
  positive return. Null with fewer than 12 such windows.

Update the `get_fund` description in `mcp/server.js` to name them. Tests in `mcp/funds.test.js`.

### 2. Rules in the plan text

The plan (markdown, via `wealth-record`'s plan rule) gains a "Seasonal deploy" section: the
±10-point band, and one proxy fund per target category. Proposed proxies (checked 2026-12-15 on mfapi):
Nifty 50 → UTI Nifty 50 Index Direct Growth (120716); gold → SBI Gold Fund Direct Growth (119788);
US → Motilal Oswal S&P 500 Index Direct Growth (148381); liquid/debt → Parag Parikh Liquid Direct
Growth (143269). The builder matches these to the user's actual target categories and asks about any
category without one.

### 3. The deploy flow in `wealth-review`

A new step for "I have ₹X":

1. Ask whether any of it may be needed within two years; that part goes to liquid/debt, untilted.
2. Plain split: close the target gaps from the overview's drift (the existing step 6).
3. For each asset class, fetch its proxy with `get_fund` and, for equity, the Nifty P/E and where it
   sits in its own history (web, cited).
4. Tilt each class from its target, within ±10 points (*my call, adjustable in the plan*): below
   trend −5; equity P/E in the top fifth of its history −5; a written macro thesis ±5. The weight
   removed goes to classes above trend, else to liquid/debt. Then split the lump to close gaps
   against the tilted targets, choosing funds as in step 5 of the skill.
5. Present: the recommendation first, a table of signals per class, the tilted and the plain split,
   and the not-a-licensed-adviser line.
6. Once the user decides, append the deploy to a "Deploy log" in the plan (date, amount, signals,
   tilted split, plain split, the macro thesis in one line).

## Left to the builder

Field names, the tool description wording, how the skill text is phrased, test cases.
