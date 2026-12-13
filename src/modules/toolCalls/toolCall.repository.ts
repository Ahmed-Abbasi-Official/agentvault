import type { Db } from "@/lib/db/types";

export type ToolCallStatus = "pending_approval" | "executed" | "rejected" | "blocked" | "failed";

export type ToolCall = {
  id: string;
  agentId: string;
  idempotencyKey: string;
  toolName: string;
  amountCents: number;
  payload: Record<string, unknown>;
  status: ToolCallStatus;
  decisionReason: string | null;
  result: Record<string, unknown> | null;
  createdAt: string;
};

export type NewToolCall = {
  agentId: string;
  idempotencyKey: string;
  toolName: string;
  amountCents: number;
  payload: Record<string, unknown>;
};

const TOOL_CALL_COLUMNS = `
  id,
  agent_id AS "agentId",
  idempotency_key AS "idempotencyKey",
  tool_name AS "toolName",
  amount_cents AS "amountCents",
  payload,
  status,
  decision_reason AS "decisionReason",
  result,
  created_at AS "createdAt"
`;

// IDEMPOTENCY: ON CONFLICT DO NOTHING uses the UNIQUE (agent_id, idempotency_key) constraint.
// If two identical requests arrive at the same moment, Postgres makes the second one wait,
// then reports "already exists". Returns the new id, or null if this call was already stored.
export async function insertToolCallIfNew(db: Db, newCall: NewToolCall): Promise<string | null> {
  // The status is a placeholder; it is always updated before the transaction commits.
  const result = await db.query<{ id: string }>(
    `INSERT INTO tool_calls (agent_id, idempotency_key, tool_name, amount_cents, payload, status)
     VALUES ($1, $2, $3, $4, $5, 'pending_approval')
     ON CONFLICT (agent_id, idempotency_key) DO NOTHING
     RETURNING id`,
    [newCall.agentId, newCall.idempotencyKey, newCall.toolName, newCall.amountCents, JSON.stringify(newCall.payload)],
  );
  return result.rows[0]?.id ?? null;
}

export async function findToolCallByKey(db: Db, agentId: string, idempotencyKey: string): Promise<ToolCall> {
  const result = await db.query<ToolCall>(
    `SELECT ${TOOL_CALL_COLUMNS} FROM tool_calls WHERE agent_id = $1 AND idempotency_key = $2`,
    [agentId, idempotencyKey],
  );
  return result.rows[0];
}

export async function setToolCallOutcome(
  db: Db,
  toolCallId: string,
  outcome: { status: ToolCallStatus; decisionReason: string; result?: Record<string, unknown> | null },
): Promise<void> {
  await db.query(
    `UPDATE tool_calls SET status = $2, decision_reason = $3, result = $4 WHERE id = $1`,
    [toolCallId, outcome.status, outcome.decisionReason, outcome.result ? JSON.stringify(outcome.result) : null],
  );
}

export async function countToolCallsByStatus(db: Db): Promise<Record<ToolCallStatus, number>> {
  const result = await db.query<{ status: ToolCallStatus; total: number }>(
    `SELECT tc.status, count(*)::bigint AS total
       FROM tool_calls tc JOIN agents a ON a.id = tc.agent_id
      WHERE a.name NOT LIKE 'stress-%'
      GROUP BY tc.status`,
  );
  const counts: Record<ToolCallStatus, number> = { pending_approval: 0, executed: 0, rejected: 0, blocked: 0, failed: 0 };
  for (const row of result.rows) counts[row.status] = row.total;
  return counts;
}

export type RecentToolCall = ToolCall & { agentName: string };

export async function listRecentToolCalls(db: Db, limit: number): Promise<RecentToolCall[]> {
  const result = await db.query<RecentToolCall>(
    `SELECT tc.id,
            tc.agent_id AS "agentId",
            tc.idempotency_key AS "idempotencyKey",
            tc.tool_name AS "toolName",
            tc.amount_cents AS "amountCents",
            tc.payload,
            tc.status,
            tc.decision_reason AS "decisionReason",
            tc.result,
            tc.created_at AS "createdAt",
            a.name AS "agentName"
       FROM tool_calls tc JOIN agents a ON a.id = tc.agent_id
      WHERE a.name NOT LIKE 'stress-%'
      ORDER BY tc.created_at DESC
      LIMIT $1`,
    [limit],
  );
  return result.rows;
}
