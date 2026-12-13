-- AgentVault core tables.
-- All money is stored in cents (integers) so we never hit floating point errors.

CREATE TYPE tool_call_status AS ENUM (
  'pending_approval', -- waiting in the human approval queue
  'executed',         -- ran successfully
  'rejected',         -- admin said no
  'blocked',          -- a policy blocked it immediately
  'failed'            -- tool execution failed
);

CREATE TYPE approval_status AS ENUM ('pending', 'approved', 'rejected');

CREATE TYPE policy_rule_type AS ENUM (
  'block_tool',               -- always block matching tools
  'approval_over_amount'      -- ask a human when amount is above the threshold
);

CREATE TABLE agents (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- One budget row per agent. This is the row we lock with FOR UPDATE.
CREATE TABLE budgets (
  agent_id           uuid PRIMARY KEY REFERENCES agents(id),
  daily_limit_cents  bigint NOT NULL,
  spent_cents        bigint NOT NULL DEFAULT 0,    -- money already spent
  reserved_cents     bigint NOT NULL DEFAULT 0,    -- money held for in-flight / pending calls
  updated_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE policies (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name                    text NOT NULL,
  rule_type               policy_rule_type NOT NULL,
  tool_name               text NOT NULL,            -- exact tool name, or '*' for every tool
  amount_threshold_cents  bigint,                   -- only used by approval_over_amount
  is_active               boolean NOT NULL DEFAULT true,
  created_at              timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tool_calls (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id         uuid NOT NULL REFERENCES agents(id),
  idempotency_key  text NOT NULL,
  tool_name        text NOT NULL,                   -- e.g. stripe.refund, db.drop, github.merge
  amount_cents     bigint NOT NULL DEFAULT 0,
  payload          jsonb NOT NULL DEFAULT '{}',
  status           tool_call_status NOT NULL,
  decision_reason  text,
  result           jsonb,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),

  -- Idempotency: the same agent can never create the same call twice.
  CONSTRAINT tool_calls_idempotency_unique UNIQUE (agent_id, idempotency_key)
);

CREATE INDEX tool_calls_status_idx ON tool_calls (status);

CREATE TABLE approvals (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tool_call_id  uuid NOT NULL UNIQUE REFERENCES tool_calls(id), -- one approval per call
  status        approval_status NOT NULL DEFAULT 'pending',
  decided_by    text,
  decided_at    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX approvals_status_idx ON approvals (status);

-- Append-only audit ledger. Every row stores the hash of the previous row.
CREATE TABLE ledger_entries (
  seq           bigint PRIMARY KEY,                 -- 1, 2, 3 ... no gaps
  tool_call_id  uuid REFERENCES tool_calls(id),
  event_type    text NOT NULL,                      -- call_received, call_blocked, approved, ...
  payload       jsonb NOT NULL,
  prev_hash     text NOT NULL,
  entry_hash    text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- Single row holding the tip of the chain. Locking it makes appends one-at-a-time,
-- so parallel requests can never fork the chain.
CREATE TABLE ledger_head (
  id         smallint PRIMARY KEY DEFAULT 1,
  last_seq   bigint NOT NULL DEFAULT 0,
  last_hash  text NOT NULL,
  CONSTRAINT ledger_head_single_row CHECK (id = 1)
);

-- Genesis hash: 64 zeros means "nothing before this".
INSERT INTO ledger_head (id, last_seq, last_hash)
VALUES (1, 0, repeat('0', 64));
