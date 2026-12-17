# Assets domain review

Scope: `Asset`, `Investment` (transactions), `SIP`, value models, categories and target allocation,
currency, plus the asset forms, list and detail screens. Written 2026-12-09 against `87e8e25`,
revised the same day against the live data in the app (wealthatlas.github.io, read only).

Legend: **P0** wrong figures today · **P1** a gap that matters to the app's purpose · **P2**
worthwhile · **P3** polish. ⚠ = changes a persisted row shape (three version bumps, see
`src/platform/CLAUDE.md`).

---

## What the app is for

**One question: what is everything I own worth today, in rupees, and is it heading where I want?**

The user earns and invests in several countries but will settle in India. That sets the rules
every item below is judged by:

1. **Value now beats return history.** The headline is today's worth in INR. IRR and gain are
   context, never the source of the value.
2. **A figure the user recorded is shown as recorded,** with its date. No silent extrapolation.
   When a value is old, say so; don't grow it.
3. **Returns are shown in the primary currency, currency movement included** (superseded
   2026-12-10 by `docs/yearly-currency-rates.md`). Cost converts at each payment's yearly average
   rate, value at today's; the own-currency IRR is kept beside it and is what back-projection and
   goals grow by. This replaced "own currency only, value at today's rate, no history".
4. **Dividends count in the return** (superseded 2026-12-14, #56). A `DIVIDEND` is cash paid out,
   gross: in the holding's Gain, Return % and IRR, never in units, cost or value. A reinvested one is a
   dividend plus a BUY. Interest and coupons stay out of scope; accumulating funds carry income in
   the price.
5. **Allocation should answer "how much is in equity, debt, gold, property".** The instrument
   (fund, ETF, policy) is a label, not the bucket.

---

## What the live data shows (2026-12-09)

27 assets, 172 transactions (170 buys, 2 received, **no sells**), 15 SIPs, 3 manual exchange
rates. Net worth ₹3.50Cr; assets ₹3.57Cr.

| Finding | Holdings | Effect |
|---|---|---|
| LSE ETF prices fetched in **pence**, stored as pounds | HUKX (#12), iShares Core S&P 500 (#30) | HUKX price 10,940 read as £10,940/unit |
| Value re-derived through an IRR capped at +100% | same two | HUKX shows **£7,759**; 38 units × £109.40 ≈ **£4,157** |
| Pence price × 0.492 units, then capped | iShares Core S&P 500 (#30) | showed £600 on £300 invested, "+100%"; really £295 |
| Same holding entered twice? | HUKX (#12) and HSBC FTSE 100 Dist ETF (#17): same 7 buys, £3,800 | ≈ ₹5L counted twice |
| Manual values grown past what was entered | Kundrathur Plot (entered ₹50,00,000 in Aug, shows ₹50,75,620), EPFO (+₹47,666), Electric Mobility (+₹36,224) | value ≠ what the user typed |
| Exchange rates entered by hand on 1 Sep, no auto-refresh | USD 94, GBP 128, EUR 110 | ≈ ₹45L (12.6% of assets) is foreign; a 5% move ≈ ₹2.2L |
| ETFs split between "Mutual Funds" and "Index Fund"; same Sundaram fund in both; LIC endowment under "Fixed Deposit"; EPFO under "Pension" | ~10 holdings | allocation can't say the equity share (≈ 17% + the UK pension) |
| Real estate is 50% against a 15% target; Stock and Cash targets have no holdings | allocation | the drift warning is permanent and not actionable |

**Estimated overstatement today: about ₹10L** (HUKX ≈ ₹4.6L, the possible duplicate ≈ ₹5.2L,
iShares S&P ≈ ₹0.4L), before stale rates.

---

## P0: wrong figures

### 1. Today's value is re-derived through the IRR instead of being the value recorded
`Asset.getValueOn` for MARKET_BASED solves an IRR from the recorded value, then grows every cash
flow at that IRR to the requested date. Three consequences, all visible in the live data:
- When the solve hits its ±100% clamp (`IRRCalculator.ts:58`) the value becomes whatever 100%
  growth gives: HUKX £7,759 instead of its recorded figure, iShares S&P exactly 2× cost. The clamp
  also **hid the pence bug (2)** behind a plausible number.
- A value entered in August is grown to today at the asset's IRR (Kundrathur +₹75,620).
- The solver doesn't check convergence and fails once a holding has a sell (first draft, verified
  by test: value 102 where it should be 75). No sells today, but the first one will corrupt value.

**Change:** today's value (`getValue`, and `getValueOn` for any date on or after the valuation
date) =
- *units tracked and a per-unit price*: price × units held now;
- *otherwise*: the recorded value + net money added after its date, **no growth**.

IRR stays for the IRR column, past points on the timeline and goal projections. Separately make
the solver honest: bracketed bisection with a convergence test, 0 (logged) when no rate fits,
no clamp. Tests for sells, received-only, sold-out and the < 1 year rule (see 6).

### 2. London-listed prices arrive in pence
Alpha Vantage quotes `.LON` GBP lines in pence (GBX). The stock template returns `05. price` as
is, so a £109.40 unit is stored as 10,940. Affects HUKX (#12) and iShares Core S&P 500 (#30).
- **Change:** the template divides by 100 for `.LON` symbols on GBP assets (with a comment saying
  why), and the two assets' scripts get the same fix. Once 1 lands, a wrong price shows as an
  obviously wrong value instead of being masked.

### 3. A per-unit price on an asset with no units is valued as one unit (latent)
`getMarketValue` uses `getCurrentHoldings() ?? 1`. Right for scripts that return a whole position,
wrong for a NAV/price script on an asset whose buys have no quantity. No live holding hits this
(#30 was first misread as one: it holds 0.492 units).
- **Change:** on the detail page, when a script value
  exists and no units are recorded, say "Valued as one unit — record units if this is a price".
  No guessing in the model.

### 4. Exchange rates are hand-entered and three months old
The currency model already supports a rate script re-run every 24 hours, keeping only today's rate
(`ICurrencyRate.script`, `CurrencyService`). Nobody has set one, so rates are frozen at 1 Sep.
This is the "other way" to handle FX without history: only today's rate matters (principle 3).
- **Change:** ship a ready rate script (a free, keyless source such as frankfurter.app) as the
  default for every non-base currency, with one-click setup in Settings. Show "rates as of …" next
  to net worth and warn when older than a week. No row shape change.
- **Done:** Settings → Currencies → "Use live rates" gives every currency without a script the
  keyless Frankfurter (ECB) script; it covers about 30 currencies, INR, GBP, USD and EUR among them.

---

## P1: matters to the app's purpose

### 5. Allocation by asset class ⚠
`AssetCategory` mixes vehicle (Index Fund, Mutual Funds, Stock), product (Fixed Deposit) and
wrapper (Pension). The live data shows the result: ETFs in both "Mutual Funds" and "Index Fund",
one Sundaram fund in each, an LIC endowment as "Fixed Deposit".
- **Change:** a closed `assetClass`: Equity · Debt · Cash · Real estate · Gold · Crypto · Other.
  Target allocation and drift move onto it. `category` becomes a free-text label with suggestions.
- **Migration:** Index Fund / Stock / Mutual Funds → Equity, Debt / Fixed Deposit → Debt, Gold →
  Gold, Real Estate → Real estate, Cash → Cash, Cryptocurrency → Crypto, Pension / Other → Other,
  flagged once for review (EPFO is Debt; a UK workplace pension is usually Equity). Existing target
  percentages are summed per class.
- **Your call:** should inherited land and personal jewellery count toward allocation at all? A
  per-asset "exclude from allocation" switch (⚠, same bump) would make the drift warning meaningful.
- **Done (decided: land and jewellery excluded):** `assetClass` (closed, `src/shared/AssetClass.ts`)
  and `excludeFromAllocation` on the asset row; versions bumped (schema 18, snapshot 22, backup 6).
  No row rewrite: an old row reads its class from its category and shows an amber "Equity? Edit to
  confirm" chip until saved. Drift, the settings form and the dashboard allocation chart group by
  class over the holdings not excluded; the dashboard says what the excluded ones are worth. Old
  category targets read as their class, summed. The bridge reads and writes both fields.
  Since replaced: the classes are a list the user manages in Settings
  (`docs/superpowers/specs/2026-12-17-managed-asset-classes-design.md`).

### 6. Show how old every value is, and label young returns honestly
- List and detail show "as of 28 Aug" under the value, in a warning colour past 90 days. The date
  exists (`getMarketValueDate`). Six holdings are valued in August.
- A holding under a year old shows an absolute return labelled "since <date>", not "% a year"
  (`calculateFutureValueOnIRR` grows any flow under a year by a full year, so today's "IRR" is the
  absolute return anyway).
- **Done:** list and detail show "as of <date>", amber past 90 days (`Asset.isValueStale`). Under a
  year at its valuation date (`Asset.getReturnSince`), the detail page shows "Gain since <date>" with
  no IRR, the list shows "under a year" in the IRR column and sorts them with holdings that have no
  IRR. Goals count them at 0% by the same rule.

### 7. Foreign-currency rows show no rupee figure
The list shows £18,538 for the UK pension; only the group total is in INR.
- **Change:** a secondary line with the INR value on non-INR rows, and a "% of net worth" column.
  Gain and IRR stay in the holding's currency (principle 3).

### 8. "Invested" and Return % after a partial sell
`getTotalInvestedAmount` = buys − sells, so a sale subtracts its proceeds, not the cost of the
units sold. Latent today (no sells), wrong from the first one.
- **Change:** Invested = cost of what is still held (average cost × units, or the pro-rata share
  when units aren't tracked); show realised gain separately on the detail page. Computed on read.

### 9. The market value field says "per unit" but stores the whole holding
The placeholder reads "Current market price per unit"; `manualValue` is the whole position (your
data agrees: #32 has 38 units and a manual value of 300).
- **Change:** relabel it "Current value of the whole holding" and use `AmountField`.

### 10. Fixed-income assets can't get a maturity date in the form
Only the bridge can set it. None of your assets use FIXED_INCOME today (EPFO is market-valued with
an unused 8% rate), so this is low in P1.
- **Change:** show Maturity date (optional) in the Fixed-income section.

---

## P2: worthwhile

Done 2026-12-09: 11 (`Asset.getStatus`, closed hidden behind a switch), 12, 14, 15, 16 (only Fixed
Deposit maps to Fixed income; no policy category exists), 17, 18 (`findPossibleDuplicates`).

11. **Closed and matured holdings:** compute Active / Matured / Closed on read; hide Closed behind a
    toggle. No new field.
12. **Splits and bonus units:** allow a zero-amount BUY that only adds units (validator only).
13. **Category picker loses unknown values:** Autocomplete with free text (goes with 5). **Done**
    with 5; the `AssetCategory` enum stays as the suggestion list. Removed with the category
    itself on 2026-12-17: the asset class is the one grouping.
14. **Price × units + fees entry** in the transaction form, filling in the total.
15. **Detail page:** average cost and current price per unit, realised gain (from 8).
16. **Default the value model from the category** (Policy → Maturity, FD → Fixed income).
17. **Show ISIN only for market-priced assets.**
18. **Possible duplicate warning:** same name or ISIN on two assets, shown on the list. (The
    HUKX pair would have been caught.)
19. **Account field ⚠** (free text: "Zerodha", "Vanguard ISA", "NRE FD"), with group-by. Useful for
    where to sell and for tax, but it doesn't change what you're worth, so it moved down from P1.
    Done 2026-12-10: optional `account`, suggested from the ones in use; the list groups by category
    or account. Bumps schema 19, snapshot 23, backup 7.0.0.
20. **Endowment policies:** maturity-based value overstates what an LIC policy would pay if
    surrendered today. Allow an optional manual "current value" that wins when it is newer.
    Done 2026-12-10: the form's "Surrender value today" reuses `manualValue`, so no row change.

## P3: polish

Done 2026-12-09, with the deletes. 22 covers the SIP form's title only; the asset page still says
"Add SIP". The market value field (9) stays a plain number field: `AmountField` reads a typed 0 as
empty, and 0 is a real value (written off).

21. SIP form submit says "Create SIP" while editing.
22. Label SIP as "Recurring investment (SIP)".
23. SIP frequency uses a native `<select>`; use MUI `Select`.
24. Transaction form date uses `new Date(value)`; use `parseUtcDay`.
25. Interest-rate helper: "effective annual rate".
26. Mobile list row: show value age or category instead of the value-model label.

## Delete / simplify

- `IRRCalculator`: the ±100% clamp and the heuristic stepping loop (replaced in 1).
- `InvestmentFormDialog`: the "Formatted: ₹ …" caption and the summary card's repeated total.
- `SIPFormDialog`: the display-quantity format/parse/blur boilerplate.
- `Asset.getTotalInvestedAmount`: the repeated date filter.
- `AssetCategory` as a closed enum, once `assetClass` (5) exists.
- Generic "Please ensure all required fields…" alerts.

## Dropped after the review of purpose

- **Income transaction type** (was P1): dropped then, built later as `DIVIDEND` (principle 4).
- **FX-aware returns / `baseAmount` per transaction** (was P1): done another way, with yearly
  average rates converted on read rather than a stored amount per transaction (principle 3).

## Your data to tidy (no code)

- HUKX (#12) and HSBC FTSE 100 Dist ETF (#17): one holding entered twice? Delete one.
- Done 2026-12-09: the scripts on #12 and #30 now divide the pence quote by 100
  (HUKX £7,759 → £4,141; iShares S&P £600 → £295).
- Sundaram Nifty 100 Equal Weight: two assets (#9 under Index Fund, #15 under Mutual Funds). If
  they're two folios, fine; give them the same category until 5 lands.
- EPFO: an 8% interest rate is set but ignored (market-valued). Either remove it or switch to
  Fixed income at the declared EPF rate.
- Target allocation: Stock 5% and Cash 5% have no holdings; Real estate 50% vs 15%.

## Order

| # | Item | Size | Row shape |
|---|---|---|---|
| 1 | ✓ Value = recorded value; honest IRR solver | M | – |
| 2 | ✓ Pence fix in the LSE template | XS | – |
| 3 | ✓ One-unit warning | XS | – |
| 4 | ✓ Auto exchange rates + "as of" | S | – |
| 6 | ✓ Value age + young-return label | S | – |
| 7 | ✓ INR line on foreign rows, share of total | S | – |
| 5, 13 | ✓ Asset class + allocation on it; free-text category | M | ⚠ |
| 8 | ✓ Invested after sells | S | – |
| 9, 10 | ✓ Form labels, fixed-income maturity date | XS | – |
| 11–20 | P2: ✓ 11–20 | S each | 19 ⚠ |
| 21–26, deletes | ✓ P3 and deletes (the `AssetCategory` enum stays, as category suggestions) | XS each | – |

1–4 together remove the ≈ ₹10L overstatement and the stale rates without any schema change.
5 (and 19 if wanted) is the only version bump, alongside the bridge schema text (`mcp/server.js`)
and the wealth skills.
