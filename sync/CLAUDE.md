# wealth-atlas-sync (backend)

Loaded when working in `sync/`. A pnpm workspace package that shares no code with the app; the
contract is HTTP, documented endpoint by endpoint in `README.md`. The client side and *why* the
protocol looks like this are in `src/platform/sync/CLAUDE.md` — read it before changing semantics.

```bash
pnpm --filter wealth-atlas-sync type-check
pnpm --filter wealth-atlas-sync test        # vitest, src/handler.test.ts
pnpm --filter wealth-atlas-sync build       # esbuild → dist/handler.js (the only file packaged)
cd sync && AWS_PROFILE=<profile> ./deploy.sh [stage]   # refuses to run with no explicit creds;
                                                       # checks account against .deploy-account
```

One Lambda (`src/handler.ts`, routed on method + path) over one DynamoDB table
(`wealth-atlas-sync-<stage>`), Serverless Framework 3, node20 arm64, `us-east-1`. No auth: the key
id is an unguessable UUID and the payload is encrypted client-side, so the server stores an
**opaque blob** and never inspects it.

## Invariants

- **Two items per dataset**: `<keyId>` is the pointer `{version, updatedAt}`, `<keyId>#payload`
  the blob. `GET /data/{keyId}/version` reads only the pointer, because DynamoDB bills a read by
  the stored item size — a projection would not make it cheap.
- **`version` is a server-owned counter**, +1 per accepted write. Never replace it with a
  timestamp or let a client set it.
- **Every PUT names `expectedVersion`** (400 without it) and writes pointer and blob in one
  `TransactWriteCommand`, conditional on the stored version; a mismatch is **409** with the
  current `version`/`updatedAt` in the body, which the client turns into a `SyncConflict`.
- **Deploy order:** the app first, then the backend. A backend that requires `expectedVersion`
  refuses every push from an app build that does not send it.
- Responses carry CORS headers on every route; new routes need their `options` event in
  `serverless.yml` too.
- `package.patterns` is an allow-list (`dist/handler.js` only) so local files such as
  `.deploy-account` never ship.
