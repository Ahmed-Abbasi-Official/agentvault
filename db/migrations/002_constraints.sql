-- Consistency rules enforced by the database itself.
-- Even if application code has a bug, Postgres refuses bad data.

-- Budget can never be negative and can never be overspent.
ALTER TABLE budgets
  ADD CONSTRAINT budgets_non_negative
    CHECK (daily_limit_cents >= 0 AND spent_cents >= 0 AND reserved_cents >= 0),
  ADD CONSTRAINT budgets_never_overspent
    CHECK (spent_cents + reserved_cents <= daily_limit_cents);

ALTER TABLE tool_calls
  ADD CONSTRAINT tool_calls_amount_non_negative CHECK (amount_cents >= 0),
  ADD CONSTRAINT tool_calls_key_not_empty CHECK (length(idempotency_key) > 0);

-- A threshold is required for approval rules, and meaningless for block rules.
ALTER TABLE policies
  ADD CONSTRAINT policies_threshold_matches_type CHECK (
    (rule_type = 'approval_over_amount' AND amount_threshold_cents IS NOT NULL AND amount_threshold_cents >= 0)
    OR
    (rule_type = 'block_tool' AND amount_threshold_cents IS NULL)
  );

-- An approval is "decided" exactly when it has a decision time and a decider.
ALTER TABLE approvals
  ADD CONSTRAINT approvals_decided_fields CHECK (
    (status = 'pending' AND decided_at IS NULL AND decided_by IS NULL)
    OR
    (status <> 'pending' AND decided_at IS NOT NULL AND decided_by IS NOT NULL)
  );

-- Hashes are always 64 hex characters (SHA-256).
ALTER TABLE ledger_entries
  ADD CONSTRAINT ledger_hash_format CHECK (
    prev_hash ~ '^[0-9a-f]{64}$' AND entry_hash ~ '^[0-9a-f]{64}$'
  );
