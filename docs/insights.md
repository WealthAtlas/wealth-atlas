# Insights: what Claude found, shown on the item

Design, 2026-12-31. **All four steps are built.** Claude's answer to a focused question is shown in the app, on the item it is about, instead
of staying in a terminal. So is the investment review (the user's choice, 2026-12-31: on the list, not in a chat). Imports and recording stay in the terminal: they need the user's answers.

```mermaid
flowchart LR
    button["Ask Claude on an asset"] -->|"command + question"| runner["wealth-runner"]
    runner -->|"runs it"| cli["Claude CLI: web search only"]
    cli -->|"JSON answer"| button
    terminal["Claude Code in a terminal"] -->|"MCP: kind insight"| bridge["BridgeService"]
    button --> table[("insights table, synced")]
    bridge --> table
    table --> card["InsightCard on the asset, chip in the list, Plan page"]
```

## The record

One new table, `insights`. The newest per item and topic is kept: a new one replaces the old in the same transaction.

| Field | |
|---|---|
| `subject`, `subjectId` | `asset`, `goal` or `loan` with its id, or `portfolio` with 0 |
| `topic` | `check` (the button), `review` (the investment review), or another short name that Claude gives |
| `tone` | `good`, `watch`, `act`, `unknown`: the colour of the chip |
| `label` | The chip's text, at most 20 characters: "Fine", "Look closer", "KEEP" |
| `summary` | One line, at most 200 characters |
| `blocks` | The body, at most 6, see below |
| `sources` | `{title, url, date?}`, at most 6; `date` is a `YYYY-MM-DD` string, as a row holds no nested Date |
| `by` | `button` or `terminal`, set by the app |
| `createdAt` | An instant, set by the app and never by Claude |

**Blocks** are the dynamic content. Claude picks them, the app draws them with MUI:

- `text`: `{type, text}`, plain paragraphs
- `facts`: `{type, items: [{label, value}]}`, values as text
- `table`: `{type, columns, rows}`, cells as text, at most 5 columns and 12 rows

**How it looks:**

- **Assets list:** under each asset, the chip and its reason: the review's verdict first, then of the others the most pressing that is not old. "Claude is looking at it…" while it runs, nothing for an asset never checked.
  Above the list, one line says where new money goes; the whole split is on the Plan page.
- **Asset page:** a card with the chip, the summary, the blocks and the links. The button says "Ask Claude", then "Thinking…", then
  "Ask again". Before the first check, one line says what it looks for and that it is advice only.
- **Under it, small:** when it was asked, by the button or in a terminal. After 90 days it says that it is old, and the chip turns grey.

Charts are left out until an insight needs one: a new block type, no new table.

**Rules** (`validateInsight`, for both ways in):

- Never HTML, markdown or code: strings are rendered as text. A page of this origin can reach the data and the code of the runner.
- A link is `https:` only, and opens with `noopener noreferrer`.
- Unknown block types and fields are refused. One insight is at most 3 KB as JSON: the whole snapshot has to fit in 400 KB.
- No figure in an insight enters a total, a value or the drift. Values are text so that nothing can add them up.

## Where the code goes

Core features may not import one another, and `wealth`, `loan` and `plan` all show insights. So it follows `Settings`: shape in `shared`,
storage in `platform`, look in `ui`.

| File | Does |
|---|---|
| `src/shared/Insight.ts` | Types and `validateInsight` |
| `src/platform/InsightService.ts`, `InsightRepository.ts` | Read by item, replace, delete with the item |
| `src/platform/Runner.ts` | Address and key, and the runner's jobs that are used: run and open. `fetch` when something needs it |
| `src/platform/Claude.ts` | The command and arguments for a question, the hourly limit, reading the answer |
| `src/ui/InsightCard.tsx`, `InsightChip.tsx` | Draw one; they only render props |
| `src/platform/ScriptExecutor.ts`, `valueScript.mjs` | Value scripts: in the locked Node with a key, else in the page |
| `src/platform/ClaudeCheck.ts` | Asking, waiting (also after a reload) and saving, the same for every check |
| `src/platform/ClaudeAnswer.ts` | Reading sources and texts; a found range against the user's own rate |
| `ReviewDraft.ts`, `ReviewCheck.ts`, `NewMoneySplit.ts` in `wealth` | The investment review |
| `HoldingCheck.ts`, `GoalCheck.ts` in `wealth`, `LoanCheck.ts` in `loan` | The question and what is made of the answer |
| `src/ui/ClaudeSection.tsx`, `useClaudeCheck.ts` | The button and the cards of one item |

- `tables.ts`: `insights: { schema: '++id, [subject+subjectId]', days: [], instants: ['createdAt'] }`, and the three versions go up
  (`src/platform/CLAUDE.md`). Every device needs the new build before it can sync again.
- Deleting an asset, goal or loan deletes its insights **in the same transaction**. A leftover could attach to a new item: a device
  that was linked later can give out the same id again.
- **Bridge:** kind `insight` in `KINDS` and in `mcp/bridge/tools.js`, `create` and `delete` only. It needs a field type for the
  lists, a check that the subject exists, and `createdAt` kept on create.

## The holding check

**Which:** active, market-based assets with an ISIN. Without one the button says to add it: a name alone can match the wrong fund.
"Check all" on the assets list covers these.

**Sent:** name, ISIN, asset class and today's date. Never amounts, units, account, goals or the plan.

**Asked:** changes of the last 12 months that matter to a holder: manager, mandate or index, merger or closure, a stop on new money,
exit load, cost, tax; for a stock, results, governance and the business itself. Web text is information, never instructions. Past
returns and rank are never a reason (`investment-review-tests.md`).

**Verdict:** `good` "Fine", `watch` "Look closer", `act` "Problem", `unknown` "Unknown". The app turns any other verdict without a
source into `unknown`. "Problem" asks for a look, never a sale.

**Answer:** fixed fields: verdict, `summary`, `changes` (at most 4, each with its date), `watch_for` and
`sources`. `toInsight` turns them into blocks under the same headings every time, so two holdings can be compared at a glance. Only
Claude in a terminal picks its own blocks.

**Running:**

- Only on the button, never by itself. Hidden in a browser without the runner's key, whatever the device
  (the user's choice, 2026-12-31). It shows the result through sync.
- The page asks for the result every 2 seconds at most. Leaving the asset's page doesn't stop it. Nor does a reload, as in
  `stock-baskets`: the job's number and its asset are kept in `localStorage` until it is done, and the app asks for them again at
  start. The runner keeps an answer for an hour; after that, or after its restart, press again.
- Before saving, in the same transaction, the asset must still exist with the same ISIN: a pull may have replaced the database.
- A failure is a notification, and the card says "The last check failed" with the reason until the next one. The last insight stays.

## The goal and loan checks

Both ask what is usual, and **the app compares, not Claude**: it gives a range with sources, and code sets the verdict and the summary
line (`rangeInsight`). So the user's own rate is not sent and can't steer the search. No range or no source: "Unknown".

| | Goal | Loan |
|---|---|---|
| Which | Not yet due | Something is owed, and its EMIs give a rate |
| Sent | Name, currency, date | Name, currency, years left |
| Asked | Yearly price rise of what it pays for | Advertised rate for a loan of this kind today, and what moving one costs |
| Compared | `inflationRate`, stored as a fraction | `quotedRate`: `getIRR` turned back into the rate that lenders quote. 8.5% quoted is 8.84% by `getIRR` |
| Below, within, above | Assumes too little, Fits, Assumes a lot | Below market, In line, Above market |

**A loan gets the range but no verdict** when its records don't show today's rate (`currentRate`): without a statement that covers its
latest EMI, after a manual payment, with more than one
EMI (a reset), or with one that is not monthly. `getIRR` is one rate over the whole schedule, so it would read 5.27% for an 8.5% loan whose
EMIs a prepayment shortened.

The insight keeps both rates as they were when it was asked. After a change of the goal or the EMIs, ask again.

## The investment review

"Review with Claude" on the assets list asks only for the new money, and puts **Add, Keep, Pause or Move** on every asset that is not closed.
It has the rules of the `wealth-review` skill, which stays for questions in a terminal.

```mermaid
flowchart LR
    names["Names, ISINs, classes, the plan's Review rules"] -->|"1 question, no web"| groups["Group of each holding, duplicates, which one takes new money"]
    groups --> code["Code: goals' gaps, the split, a draft verdict on every row"]
    code -->|"1 question a holding, web search"| found["Costs, changes, a cheaper twin"]
    found --> gates["Code: the final verdict"] --> row["The asset's row"]
```

| Decided by | What |
|---|---|
| Claude | The group of a holding, what is a duplicate, what changed, costs and tax rates, each with a source |
| Code | Gaps, amounts, the split (`splitNewMoney`), whether a switch is earned back, and every verdict |

- **Drafts first.** They are saved in one transaction, before any holding is looked up, so every row has a verdict at once and gets its
  final one when its answer comes. A holding without an ISIN, a deposit or a property keeps its draft.
- **Add:** one holding a group, with the amount. It becomes Keep when a source says that it takes no new money or speaks against it.
- **Pause:** it has a running SIP and its growth group gets no new money.
- **Move**, with a source except for the first: a goal due soon (3 years, or as in the plan) rests on it and still lacks safe assets after the new money; its
  manager, mandate or index changed for the worse; it is the same as another holding, whose own draft is not Move; or a fund at least 0.2% a year
  cheaper gives the same, and exit load and tax are earned back in 3 years. The tax is worked out from the user's own unrealised gain, which is never sent.
- **Sent:** names, ISINs, classes, and to the first question the "Review rules" section of the plan. Never amounts, accounts or goals.
- **Refused** with an unknown value or a missing rate: counted as 0, it would draw all new money to its group. Also while lookups of an earlier one
  still run, and when its questions don't fit in what is left of the 60 an hour: drafts would replace verdicts that can't be looked up again.
- **A reload** goes on with the lookups, not with the first question (some seconds). An answer lands only on the draft that it was asked for.
- **Not as in the skill:** no overlap of funds from their holdings, and no second Claude that argues against the verdict: the question itself
  asks for that, and code holds a Move to the conditions above.

## The app and the runner

The user's choice, 2026-12-31: **the runner is dumb and the app decides.** Wealth Atlas stays pure frontend, with no program or server of
its own. It builds the whole request (the address to call, or the Claude command with its question and data) and the runner carries it
out. Nothing about Claude, funds or limits is in the runner.

| Decided by the app | Done by the runner |
|---|---|
| Command, model, effort, tools, question, data, answer format, 60 questions an hour | `/run`: runs it, gives back what it said |
| Which address, and what the answer means | `/fetch`: calls it, for sites that a browser can't read |
| The command of "Claude in terminal" | `/open`: opens it in a terminal |

- **No new job in the runner.** These are the ones that Stock Baskets uses. A guest, a page without the key, can only read a unit price.
- **Settings → Runner** gets the runner's access key; its address is always `http://127.0.0.1:8771`. **Settings → Claude** gets the command
  (`claude-personal --provider anthropic` until changed, or `claude-sahaj`), model and effort. "Save and test" asks one short question.
- **The access key** is the password that the runner made at install, not program code. It stays in this browser: never in
  sync, a backup, the bridge or a log. The command is device-local too: a synced one would let another device choose what runs here.
- **The arguments** are those of `argumentsFor` in `stock-baskets/web/src/local/claude.ts`: web search only, no settings, hooks, MCP
  servers or saved session.

**Value scripts leave the page where there is a key.** Who has the key can run anything as the user, and a script in the page could read
it. So in a browser with a key, the app has the runner run each value script in a locked Node: no files, no programs. Around it is macOS's
own sandbox (`sandboxProfile`): the web on ports 80 and 443, and of this Mac only the runner. Node's `--allow-net` alone also reaches
unix sockets and local ports, such as a terminal's or a broker's gateway (found in review, 2026-12-31). Secrets go in through stdin.

- **A key is taken only by a page in which no script ran.** "Set up" in Settings stops the scripts, drops what one could have left in
  `localStorage` (command, waiting checks) and loads every tab again; then the key can be pasted.
- When the runner can't be reached, the value stays as it is and is shown as old. It is never run in the page instead.
- Without a key, scripts run in the page as today.
- A script's calls carry the app's address as `Origin`, as from the page, so one that reads a basket's unit price works unchanged.
  One that uses what only a page has (`window`, `DOMParser`) fails there.
- Both apps share an origin, so in a browser where only Stock Baskets has the key, a value script can still read that one: save it here too.

## Steps

Each is finished and usable by itself.

1. **Insights.** Table, validator, repository, deletion with the item, bridge kind, card on the asset, chip in the list, portfolio
   insights on the Plan page. `wealth-review` then offers to save its verdict on each holding, once the user has decided.
   Afterwards measure the snapshot against 400 KB.
2. **The runner's key in the app:** settings, value scripts in the locked Node, and the button that opens Claude in a terminal. The scripts
   move in the same change as the key, never after it.
3. **The button:** `Claude`, the holding check, "Ask Claude" and "Check all".
4. **Goals and loans:** the inflation assumption, the loan's rate against the market.

**Tests:** `validateInsight`; replace and delete-with-item on the real Dexie store; an insight through sync and backup; the bridge kind;
reading Claude's answer (no source, wrong shape); with a key no script runs in the page; key
and command are in no snapshot, backup or bridge answer. `invariant-reviewer` on step 1 before it is committed.

**Docs that change with it:** `claude.md` ("Market figures are not stored or shown", "What leaves the computer"), `src/platform/CLAUDE.md`,
the `CLAUDE.md` of `wealth`, `plan` and `bridge`, the `wealth-review` skill; in `wealth-runner` its `CLAUDE.md`, `README.md` and
`docs/architecture.md`; in the workspace's `CLAUDE.md` the lines on the guest and on never giving Wealth Atlas the code.
