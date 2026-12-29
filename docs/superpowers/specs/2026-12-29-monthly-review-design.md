# Investment review: where does new money go, and does anything need to move?

## Intent

The user invests periodically and wants, whenever they ask and in any words: where new money goes, what
to stop feeding and, rarely, what to move. Code measures, Claude agents research and challenge, Claude
suggests, the user decides and places every order.

**The review knows nothing about this particular plan.** Goals with dates, and the assets allocated to
them, say what is short term and what is long term. Changing a goal changes the advice; no rule, skill
text or code changes.

## Goals

- One verdict with its reason for every holding: ADD, KEEP, PAUSE or MOVE.
- No target percentages to choose or maintain.
- A rule moves money only if it held up on past data, or is a date, a cost or a duplicate.
- Claude never estimates a figure: the app or a tool computes it.

## Non-goals

- Picking stocks (`stock-baskets` does that; a basket is one asset here), automatic orders, a new app,
  screen, table or row shape, scheduled runs, paid data.
- Predicting which market does best next year.

## Anti-goals

- Churn: most reviews should have no MOVE. "Overpriced" or "trailing its peers" is never a reason.
- An agent's web finding treated as a measured fact, or advice with no source.

## Approaches

- **Target percentages (what the app has):** rejected by the user as meaningless. Four mixes with
  liquid money returned 11.6-12.1% a year since 2006; the exact numbers hardly mattered.
- **Goals decide what must be safe, the rest is spread evenly (chosen).** The user asked for goals to
  drive it and for it not to depend on one plan.
- **Forecast-led (rankings, trend):** built, tested, failed. See Evidence.

## Rules

They live in the plan text as a "Review rules" section, so the user can change a number there.

1. **Soon means within 3 years.** Money a goal needs by then belongs in safe assets (FDs, liquid or
   other short debt funds). A goal's gap is the app's own
   shortfall when all its assets are safe (interest to come is counted), else its inflation-adjusted
   amount less today's safe assets. New
   money fills the nearest goal's gap first.
2. **The rest is spread evenly over the growth groups**, by default Indian shares, US shares and gold.
   New money goes to the smallest until it matches the next, then to both, and so on. The plan maps the
   user's asset classes to groups and lists any left out, such as property or crypto. Claude proposes the
   mapping once; a new group joins only when the user says so, or a tiny holding would take everything.
3. **Nothing is sold to even things out.**

| Verdict | When |
|---|---|
| ADD | Rule 1 or 2 sends new money there. A low-cost index fund, or the fund held if nothing speaks against it |
| KEEP | Nothing to do |
| PAUSE | Its group is getting no new money: suggest pointing its SIP to where rule 1 or 2 sends money |
| MOVE | One of the reasons below, it survives the challenger, and the cost is shown |

MOVE reasons: a goal within 3 years rests on assets that can fall, and new money can't close the gap in
time; it duplicates another holding; the same exposure costs clearly less, and the saving repays exit
load and tax within 3 years; or the fund's mandate or manager changed for the worse.

**Large purchases need no special case.** "Flat, 2032" is a goal: it stays in growth until 3 years
before, then the review builds up its safe money. A home, plot or building already bought is an asset
the user marks as left out of allocation: counted in wealth, not in the spread. The review says when
property is over half of all wealth, as a fact, not a verdict.

**What it says when the data is thin:** no goals: everything is long term, and it says so. A goal with
nothing allocated: asks which assets are for it. An asset allocated over 100% across goals: flagged,
because the same money can't pay twice. An asset in no goal: long-term wealth.

## The review (`wealth-review` skill)

**No keyword.** It starts from what the user means: "review my investments and give me suggestions",
"I have ₹50,000", "should I get out of anything?". A narrow question gets a narrow answer. Without an
amount, don't stop to ask: give verdicts and the split of an example ₹1,00,000, and say it is one.

1. **Read** the overview, plan, goals, holdings and SIPs.
2. **Measure:** goal gaps, `split_new_money`, `fund_overlap` across the funds held.
3. **Research, in parallel:** at most four agents, one per group with an ADD or possible MOVE: cost, manager
   or mandate change, closure, exit load, tax. Every claim has a source and a date.
4. **Challenge:** one agent argues against each ADD and MOVE. It can only make a verdict more cautious.
5. **Suggest:** the answer first, then every holding with verdict, amount and reason, what the
   challenger said, valuation and news as context that changes no amount, and that Claude is not a
   licensed adviser.
6. **Record** what the user decided by *replacing* the plan's "Latest review" section. Older ones stay
   in the plan's history. Every version is stored whole under a 400 KB sync limit, so nothing is
   appended without end.

Agents get names, codes and percentages, never balances, amounts or account names. They only read.

## Tools (`mcp/`)

- `fund_overlap(schemeCodes)`: built. A high figure is a prompt to compare holdings, not proof: a flexi
  cap fund scored 0.96 against the Nifty 50.
- `split_new_money({amount, goalGaps: [{name, gap}], groups: [{name, value}]})`: rules 1 and 2, to the rupee.
  Goal gaps come nearest first. Refuses negative or missing values and an empty group list.
- `backtest`: kept as evidence, not offered to Claude.

## Moving off the targets

With the user, over the bridge, previewed first: clear the percentages but keep the class names, which
assets use; replace the plan's "Seasonal deploy" section with "Review rules". Check first that the
dashboard, which compares shares with targets, reads well with none.

## Evidence (2026-12-29)

In rupees, 2006-04 to 2026-11, before tax. One period, unusually good for gold and US shares.

### Even spread, smallest first: kept

1 a month for 10 years, 128 start months, yearly return:

| Rule | From nothing: average, worst | Starting with 60 in India: average, worst |
|---|---|---|
| Smallest first | 13.9%, 9.3% | 12.7%, 8.4% |
| Equal split | 13.9%, 9.4% | 12.5%, 7.4% |
| All India | 12.1%, 4.0% | 11.6%, 4.9% |

### Three years: kept

How often money ended below what was put in, over every start month:

| Held for | In thirds: lost, worst | Indian shares alone: lost, worst |
|---|---|---|
| 1 year | 6%, -19% | 22%, -53% |
| 2 years | 2%, -5% | 17%, -31% |
| 3 years | 0%, +9% | 3%, -5% |
| 5 years | 0%, +45% | 2%, -7% |

Three years fits money that is spread. Money in one market needs longer.

### Fund ranking: dropped (`mcp/funds/backtest.js`, 2026-12-29)

Funds were ranked at each year end from 2018 to 2022 on 3-year returns, consistency, drawdown and
momentum, closed funds included. Yearly return over the next 3 years, before tax and exit load:

| Category | Top 3 | Median | Bottom quarter | Nifty 50 fund | Result |
|---|---|---|---|---|---|
| Large cap | 15.4% | 16.4% | 16.1% | 15.2% | Fail |
| Large & mid cap | 19.4% | 19.9% | 19.8% | 15.2% | Fail |
| Mid cap | 21.5% | 23.6% | 25.6% | 15.2% | Fail |
| Small cap | 26.1% | 26.2% | 24.4% | 15.2% | Fail |
| Flexi cap | 17.9% | 17.6% | 17.5% | 15.2% | Fail |
| Focused | 17.6% | 17.9% | 21.0% | 15.2% | Fail |
| ELSS | 17.8% | 18.0% | 18.2% | 15.2% | Fail |
| Multi cap | 23.8% | 21.5% | 22.2% | 15.5% | Pass, 4 dates only |
| Value | 20.9% | 20.2% | 20.9% | 15.2% | Pass, 3 of 5 dates |

Two passes in nine tries can be luck. So past returns neither pick a fund nor condemn one. Limits: five
start dates with overlapping windows; the Nifty 50 is not a like-for-like yardstick for mid and small
caps; categories are the latest recorded ones.

### Trend tilt: dropped

Tested as `wealth-review` states it (a class below its 10-month average
loses 5 points; classes above trend gain them, at most 10; the rest to liquid) on every monthly lump
since 2007 where it changed the split. The mark, set beforehand: better after 3 years on average and at
least 60% of the time. Yearly return over 3 years:

| India / gold / US / liquid | Tilted | Plain | Tilted was better |
|---|---|---|---|
| 50 / 15 / 20 / 15 | 12.65% | 12.70% | 56% of 117 |
| 70 / 10 / 10 / 10 | 12.24% | 12.32% | 54% of 117 |
| 40 / 20 / 20 / 20 | 12.52% | 12.56% | 56% of 117 |

The worst 3-year outcome was slightly worse with the tilt in all three. The Indian index did better
after months below trend (15.0% a year) than above it (10.1%), the opposite of what the rule assumes.
Data: UTI Nifty 50 Regular (100822), HDFC Liquid Regular (100868), gold futures and S&P 500 with
dividends in rupees. The P/E and macro parts are untested: no free history of index P/E was found.

Data traps met: Yahoo's *monthly* gold bars skip about two months a year (use daily bars), and a liquid
fund's face value went from 10 to 1000 in August 2015.

## Testing

Unit tests for `split_new_money`: gaps first and nearest first, amount smaller than the gap, smallest
raised to the next, ties shared, the parts add up to the amount. Try the skill on differently worded
requests, on changed goals, and on narrow questions. Then one real review with the user.

## Calls made for the user to check

Three years; the three default groups; smallest first; property over half is only mentioned; at most
four researchers and one challenger.
