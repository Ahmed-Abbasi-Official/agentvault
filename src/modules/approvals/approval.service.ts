import { withTransaction } from "@/lib/db/withTransaction";
import { AlreadyDecidedError, NotFoundError } from "@/lib/errors";
import { releaseReservedBudget } from "@/modules/budget/budget.repository";
import { runToolAndSettleBudget } from "@/modules/gateway/runToolCall";
import { appendLedgerEntries } from "@/modules/ledger/ledger.repository";
import { setToolCallOutcome } from "@/modules/toolCalls/toolCall.repository";
import { lockApproval, markApprovalDecided, type ApprovalWithCall } from "./approval.repository";

// Locks the approval and makes sure nobody decided it before us.
async function lockPendingApproval(
  client: Parameters<typeof lockApproval>[0],
  approvalId: string,
): Promise<ApprovalWithCall> {
  const approval = await lockApproval(client, approvalId);
  if (!approval) throw new NotFoundError("Approval not found");
  if (approval.approvalStatus !== "pending") {
    throw new AlreadyDecidedError(`Already ${approval.approvalStatus} by ${approval.decidedBy}`);
  }
  return approval;
}

export type ApprovalDecisionResult = {
  approvalId: string;
  toolCallStatus: string;
  result: Record<string, unknown> | null;
};

// Admin clicked "Approve": run the tool exactly once and spend the reserved budget.
export async function approveRequest(approvalId: string, decidedBy: string): Promise<ApprovalDecisionResult> {
  return withTransaction(async (client) => {
    const approval = await lockPendingApproval(client, approvalId);
    await markApprovalDecided(client, approvalId, "approved", decidedBy);

    const run = await runToolAndSettleBudget(client, approval.call);
    await appendLedgerEntries(client, [
      { toolCallId: approval.call.id, eventType: "approval_granted", payload: { approvalId, decidedBy } },
      ...run.events,
    ]);
    return { approvalId, toolCallStatus: run.status, result: run.result };
  });
}

// Admin clicked "Reject": the tool never runs and the reserved budget is given back.
export async function rejectRequest(approvalId: string, decidedBy: string): Promise<ApprovalDecisionResult> {
  return withTransaction(async (client) => {
    const approval = await lockPendingApproval(client, approvalId);
    await markApprovalDecided(client, approvalId, "rejected", decidedBy);

    await releaseReservedBudget(client, approval.call.agentId, approval.call.amountCents);
    await setToolCallOutcome(client, approval.call.id, { status: "rejected", decisionReason: `Rejected by ${decidedBy}` });
    await appendLedgerEntries(client, [
      { toolCallId: approval.call.id, eventType: "approval_rejected", payload: { approvalId, decidedBy } },
    ]);
    return { approvalId, toolCallStatus: "rejected", result: null };
  });
}
