# 🛡 AgentVault — AI Agent Security & Spend Firewall

AgentVault sits between AI agents (Claude, Cursor…) and real tools (Stripe, production DB, GitHub).
Every tool call goes through the gateway first:

- **Low-risk call** → runs straight away.
- **Dangerous tool** (e.g. `db.drop`) → blocked.
- **Expensive / risky call** → waits in a **Human Approval Queue** (1-click Approve / Reject).
- **Every step** is saved in a **SHA-256 hash-chained, append-only audit ledger**.

The problems it solves: an agent deleting the production DB, sending a double refund, or burning the whole budget in an infinite retry loop.

## Pages

| Page | What it does |
|---|---|
| `/dashboard` | Live metrics, agent budgets, **live ACID stress test** |
| `/approvals` | Approve / reject queue + decision history |
| `/policies` | Add, disable, delete rules |
| `/audit-log` | Tamper-proof history with a "chain verified" badge |

## How ACID is achieved (PostgreSQL)

| Property | How |
|---|---|
| **Atomicity** | `withTransaction()` (`src/lib/db/withTransaction.ts`). One gateway call = one transaction: tool-call row, budget reservation, approval row, ledger entries. Any error → `ROLLBACK`, nothing is half-saved. |
| **Consistency** | DB `CHECK` constraints: `spent + reserved <= daily_limit`, no negative money, valid hash format, approval fields consistent. Even buggy code cannot store bad data. |
| **Isolation** | `SELECT … FOR UPDATE` on the **budget row** (parallel calls queue up, so the limit can never be overspent) and on the **approval row** (two admins clicking Approve together → one wins, the other gets `409`). |
| **Durability** | Postgres `COMMIT` (Supabase). The ledger is append-only: triggers block `UPDATE`, `DELETE`, `TRUNCATE`. |
| **Idempotency** | `UNIQUE (agent_id, idempotency_key)` + `INSERT … ON CONFLICT DO NOTHING`. The same call sent twice (or 20× at once) runs once; replays get the original answer. |
| **Audit** | `entry_hash = SHA256(prev_hash + seq + event + payload)`. A locked `ledger_head` row serialises appends so the chain never forks. `/api/audit-log/verify` recomputes every hash. |

Budget life cycle: **reserve** (call arrives) → **commit** (tool ran) or **release** (rejected / failed).

Deadlock rule: always lock budget/approval rows first and append to the ledger last.

## Project structure

```
db/                    SQL migrations, seed, migration runner
src/app/               4 pages + API routes (thin: parse → call service)
src/modules/           business logic, one folder per feature
  gateway/             handleToolCall (the main flow), mock tool executor
  policies/            pure policy engine + repository + service
  budget/              reserve / commit / release with row locks
  approvals/           approve / reject with row locks
  ledger/              hash-chained append-only ledger
  stress/              live ACID demo scenarios
src/lib/               withTransaction, hash chain, errors, http helpers
tests/                 concurrency, double-approve, idempotency, tamper tests
```

Layers: `route → service → repository`. Routes only parse input, services hold the logic, repositories hold the SQL.

## Run locally

```bash
npm install
cp .env.example .env.local       # put your Supabase DATABASE_URL in it
npm run db:seed                  # creates tables + demo agents/policies
npm run dev                      # http://localhost:3000
```

Run the tests (use a local/test database, not production):

```bash
docker run -d --name av-db -e POSTGRES_PASSWORD=test -p 54329:5432 postgres:16
export DATABASE_URL=postgresql://postgres:test@localhost:54329/postgres
npm run db:seed && npm test
```

## Send a tool call (what an agent does)

```bash
curl -X POST http://localhost:3000/api/gateway/tool-call \
  -H 'content-type: application/json' \
  -d '{"agentName":"claude-support-agent","idempotencyKey":"refund-123","toolName":"stripe.refund","amountCents":9000}'
```

| Outcome | HTTP |
|---|---|
| `executed` | 200 |
| `pending_approval` | 202 |
| `budget_exceeded` | 402 |
| `blocked` | 403 |

Demo agents: `claude-support-agent` ($500/day), `cursor-dev-agent` ($200/day).
Tools are **mocks** (no real money or data is touched).

## Deploy (Vercel + Supabase)

1. Create a Supabase project, copy the **Transaction pooler** connection string (port 6543).
2. Locally: put it in `.env.local` as `DATABASE_URL`, then run `npm run db:seed`.
3. Push to GitHub, import the repo in Vercel, add the env var `DATABASE_URL`, deploy.

## Demo script (for the viva)

1. `/dashboard` → run **50 parallel calls**: exactly 20 succeed, spent = $100.00, never more.
2. Run **Double approve**: exactly one admin wins.
3. Run **Retry storm**: 20 identical calls → 1 execution.
4. Send a `db.drop` call with curl → blocked → appears in `/audit-log`.
5. `/audit-log` → "Chain verified". (Tampering with a row makes the badge turn red; see `tests/ledger-tamper.test.ts`.)
