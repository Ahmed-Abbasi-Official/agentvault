-- Demo data. Safe to run more than once.

INSERT INTO agents (name) VALUES
  ('claude-support-agent'),
  ('cursor-dev-agent')
ON CONFLICT (name) DO NOTHING;

-- Daily limits: $500.00 and $200.00
INSERT INTO budgets (agent_id, daily_limit_cents)
SELECT id, CASE name WHEN 'claude-support-agent' THEN 50000 ELSE 20000 END
FROM agents
ON CONFLICT (agent_id) DO NOTHING;

INSERT INTO policies (name, rule_type, tool_name, amount_threshold_cents)
SELECT * FROM (VALUES
  ('Block dropping the production database', 'block_tool'::policy_rule_type,           'db.drop',       NULL::bigint),
  ('Ask a human for refunds over $50',       'approval_over_amount'::policy_rule_type, 'stripe.refund', 5000::bigint),
  ('Ask a human for any charge over $100',   'approval_over_amount'::policy_rule_type, 'stripe.charge', 10000::bigint)
) AS v(name, rule_type, tool_name, amount_threshold_cents)
WHERE NOT EXISTS (SELECT 1 FROM policies);
