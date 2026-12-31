# What the investment review's rules rest on

Tested on past prices on 2026-12-29. The rules themselves are in `.claude/skills/wealth-review/SKILL.md`, and for the app's own review in `insights.md`.
Test a new rule for moving money the same way, with its pass mark set beforehand.

In rupees, 2006-04 to 2026-11, before tax. One period, unusually good for gold and US shares.

## Even spread, smallest first: kept

1 a month for 10 years, 128 start months, yearly return:

| Rule | From nothing: average, worst | Starting with 60 in India: average, worst |
|---|---|---|
| Smallest first | 13.9%, 9.3% | 12.7%, 8.4% |
| Equal split | 13.9%, 9.4% | 12.5%, 7.4% |
| All India | 12.1%, 4.0% | 11.6%, 4.9% |

## Three years: kept

How often money ended below what was put in, over every start month:

| Held for | In thirds: lost, worst | Indian shares alone: lost, worst |
|---|---|---|
| 1 year | 6%, -19% | 22%, -53% |
| 2 years | 2%, -5% | 17%, -31% |
| 3 years | 0%, +9% | 3%, -5% |
| 5 years | 0%, +45% | 2%, -7% |

Three years fits money that is spread. Money in one market needs longer.

## Fund ranking: dropped (`mcp/funds/backtest.js`)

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

## Trend tilt: dropped

The rule `wealth-review` used until 2026-12-29 (a class below its 10-month average
loses 5 points; classes above trend gain them, at most 10; the rest to liquid), tested on every monthly lump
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

