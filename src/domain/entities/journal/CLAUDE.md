# Decision journal

A plain log (`/journal`): the user's reasoning, with the target-allocation drift on screen at the
time. A `declined` decision is kept. Benchmark scoring was removed (it never had data to score);
a redesign is planned alongside the MCP server.

`IDecisionEvidence` deliberately **holds no `Date`**: `rehydrateSnapshotDates` walks only a row's
top-level fields, so a nested Date would come back from sync or backup as a string.
