# AgentVault — Project Memory

AI Agent Security + Spend Firewall. A gateway between AI agents (Claude/Cursor) and real tools (Stripe, Production DB, GitHub).
Low-risk calls pass through. High-risk or expensive calls wait in a Human Approval Queue (1-click Approve/Reject).

**Deadline: submission is the night of 2026-12-14. Deployment (Vercel) is compulsory.**
User speaks Hinglish (Roman Urdu + English). Reply in the same style, keep it short.

## Core requirement: ACID
| Principle | Implementation |
|---|---|
| Atomicity | One transaction per gateway call: reserve budget + tool_call row + approval row + ledger entry. Any failure rolls back everything. |
| Consistency | DB CHECK constraints (`spent + reserved <= limit`), enums, foreign keys. DB rejects bad data even if code is wrong. |
| Isolation | `SELECT ... FOR UPDATE` on budget row and on the call/approval row (two admins approving at once → only one wins). |
| Durability | Postgres commit. Ledger is append-only (UPDATE/DELETE blocked by trigger). |
| Idempotency | `UNIQUE (agent_id, idempotency_key)`; a repeated call returns the first result. |
| Audit | `hash = SHA256(prev_hash + payload)`. A single `ledger_head` row is locked so parallel calls cannot fork the chain. |

Budget lifecycle: **reserve** (on call) → **commit** (on execution) → **release** (on reject/fail).

## Stack
- Next.js (App Router) + TypeScript, frontend + API in one app
- PostgreSQL on **Supabase** (raw SQL with `pg`, NO ORM — we need full control of `FOR UPDATE`)
- Tailwind CSS, light + dark theme
- Zod for input validation
- Tools (Stripe / DB / GitHub) are **mock executors**, no real API keys
- No auth: a fake "admin" user
- Deploy: Vercel (code on GitHub). Confirm with the user before pushing or deploying.
- Optional bonus (only if time is left): `scripts/demo-agent.ts` using a real Claude agent via `ANTHROPIC_API_KEY`. Core code must not depend on it.

## Only 4 pages
`/dashboard` (metrics + live stress test), `/approvals` (queue), `/policies` (rules), `/audit-log` (tamper-proof history + chain verify badge).

## Policy rules
- amount > threshold → needs approval
- tool `db.drop` (and similar destructive tools) → block
- daily budget limit per agent

## Architecture rule
`route handler → service → repository`
- route: parse + validate the request only
- service: business logic
- repository: SQL only

## Code style (important to the user)
- Human-readable, simple, no clever tricks
- Small single-purpose functions with plain names: `reserveBudget`, `evaluateToolCall`, `appendLedgerEntry`, `approveRequest`, `computeEntryHash`
- Function-based and reusable; no classes unless needed. `withTransaction(async (client) => ...)` is written once and reused everywhere.
- Custom error classes in `src/lib/errors.ts`
- Short comments only where the WHY is not obvious

## Folder layout
```
db/migrations/   001_tables.sql 002_constraints.sql 003_ledger_triggers.sql
db/seed.sql, db/migrate.ts
src/app/{dashboard,approvals,policies,audit-log}/page.tsx
src/app/api/{gateway/tool-call,approvals/[id]/{approve,reject},policies,audit-log/verify,stress-test}/route.ts
src/lib/{db/pool.ts, db/withTransaction.ts, hashing/hashChain.ts, errors.ts}
src/modules/{gateway,policies,budget,approvals,ledger}/
src/components/
tests/   concurrency, double-approve, idempotency, ledger-tamper
```

## Phases
1. Setup + DB (Next.js, Tailwind, schema, constraints, ledger triggers, seed) ✅ DONE (verified on local Postgres; Supabase migrate pending DATABASE_URL)
2. Core engine ✅ DONE
3. Approvals + ledger ✅ DONE
4. Tests ✅ DONE (18 passing, `npm test` against local Docker Postgres on port 54329)
5. UI ✅ DONE (4 pages, light/dark; cacheComponents disabled in next.config.ts on purpose)
6. Polish + deploy: README ✅ done; REMAINING: Supabase DATABASE_URL → `npm run db:seed` → push to GitHub → Vercel (env DATABASE_URL)

## Secrets
Supabase credentials (and optional ANTHROPIC_API_KEY) come from the user later, via `.env.local` only. Never commit them, never ask the user to paste them in chat. Provide `.env.example`.
