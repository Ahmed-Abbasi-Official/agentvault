import type { Db } from "@/lib/db/types";

export type PolicyRuleType = "block_tool" | "approval_over_amount";

export type Policy = {
  id: string;
  name: string;
  ruleType: PolicyRuleType;
  toolName: string; // exact tool name, or "*" for every tool
  amountThresholdCents: number | null;
  isActive: boolean;
  createdAt: string;
};

export type NewPolicy = Pick<Policy, "name" | "ruleType" | "toolName" | "amountThresholdCents">;

const POLICY_COLUMNS = `
  id,
  name,
  rule_type AS "ruleType",
  tool_name AS "toolName",
  amount_threshold_cents AS "amountThresholdCents",
  is_active AS "isActive",
  created_at AS "createdAt"
`;

export async function listPolicies(db: Db): Promise<Policy[]> {
  const result = await db.query<Policy>(`SELECT ${POLICY_COLUMNS} FROM policies ORDER BY created_at, name`);
  return result.rows;
}

export async function listActivePolicies(db: Db): Promise<Policy[]> {
  const result = await db.query<Policy>(`SELECT ${POLICY_COLUMNS} FROM policies WHERE is_active ORDER BY created_at`);
  return result.rows;
}

export async function insertPolicy(db: Db, policy: NewPolicy): Promise<Policy> {
  const result = await db.query<Policy>(
    `INSERT INTO policies (name, rule_type, tool_name, amount_threshold_cents)
     VALUES ($1, $2, $3, $4) RETURNING ${POLICY_COLUMNS}`,
    [policy.name, policy.ruleType, policy.toolName, policy.amountThresholdCents],
  );
  return result.rows[0];
}

export async function setPolicyActive(db: Db, policyId: string, isActive: boolean): Promise<Policy | null> {
  const result = await db.query<Policy>(
    `UPDATE policies SET is_active = $2 WHERE id = $1 RETURNING ${POLICY_COLUMNS}`,
    [policyId, isActive],
  );
  return result.rows[0] ?? null;
}

export async function deletePolicyById(db: Db, policyId: string): Promise<Policy | null> {
  const result = await db.query<Policy>(`DELETE FROM policies WHERE id = $1 RETURNING ${POLICY_COLUMNS}`, [policyId]);
  return result.rows[0] ?? null;
}
