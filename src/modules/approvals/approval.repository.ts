import type { Db } from "@/lib/db/types";
import type { ToolCall } from "@/modules/toolCalls/toolCall.repository";

export type ApprovalStatus = "pending" | "approved" | "rejected";

export type ApprovalWithCall = {
  approvalId: string;
  approvalStatus: ApprovalStatus;
  decidedBy: string | null;
  decidedAt: string | null;
  requestedAt: string;
  agentName: string;
  call: Pick<ToolCall, "id" | "agentId" | "toolName" | "amountCents" | "payload" | "decisionReason" | "status">;
};

type ApprovalRow = Omit<ApprovalWithCall, "call"> & ApprovalWithCall["call"] & { callId: string };

const APPROVAL_SELECT = `
  SELECT ap.id AS "approvalId",
         ap.status AS "approvalStatus",
         ap.decided_by AS "decidedBy",
         ap.decided_at AS "decidedAt",
         ap.created_at AS "requestedAt",
         ag.name AS "agentName",
         tc.id AS "callId",
         tc.agent_id AS "agentId",
         tc.tool_name AS "toolName",
         tc.amount_cents AS "amountCents",
         tc.payload,
         tc.decision_reason AS "decisionReason",
         tc.status
    FROM approvals ap
    JOIN tool_calls tc ON tc.id = ap.tool_call_id
    JOIN agents ag ON ag.id = tc.agent_id
`;

function toApprovalWithCall(row: ApprovalRow): ApprovalWithCall {
  return {
    approvalId: row.approvalId,
    approvalStatus: row.approvalStatus,
    decidedBy: row.decidedBy,
    decidedAt: row.decidedAt,
    requestedAt: row.requestedAt,
    agentName: row.agentName,
    call: {
      id: row.callId,
      agentId: row.agentId,
      toolName: row.toolName,
      amountCents: row.amountCents,
      payload: row.payload,
      decisionReason: row.decisionReason,
      status: row.status,
    },
  };
}

export async function createApproval(db: Db, toolCallId: string): Promise<string> {
  const result = await db.query<{ id: string }>("INSERT INTO approvals (tool_call_id) VALUES ($1) RETURNING id", [
    toolCallId,
  ]);
  return result.rows[0].id;
}

// ISOLATION: locks the approval row. If two admins click "Approve" together,
// the second waits here, then sees status = 'approved' and is turned away.
export async function lockApproval(db: Db, approvalId: string): Promise<ApprovalWithCall | null> {
  const result = await db.query<ApprovalRow>(`${APPROVAL_SELECT} WHERE ap.id = $1 FOR UPDATE OF ap, tc`, [approvalId]);
  return result.rows[0] ? toApprovalWithCall(result.rows[0]) : null;
}

export async function markApprovalDecided(
  db: Db,
  approvalId: string,
  decision: "approved" | "rejected",
  decidedBy: string,
): Promise<void> {
  await db.query("UPDATE approvals SET status = $2, decided_by = $3, decided_at = now() WHERE id = $1", [
    approvalId,
    decision,
    decidedBy,
  ]);
}

export async function listApprovals(db: Db, onlyPending: boolean): Promise<ApprovalWithCall[]> {
  const filter = onlyPending ? "WHERE ap.status = 'pending'" : "";
  const result = await db.query<ApprovalRow>(`${APPROVAL_SELECT} ${filter} ORDER BY ap.created_at DESC LIMIT 100`);
  return result.rows.map(toApprovalWithCall);
}
