import { z } from "zod";
import type { PoolClient } from "pg";
import { withTransaction } from "@/lib/db/withTransaction";
import { findAgentByName } from "@/modules/agents/agent.repository";
import { createApproval } from "@/modules/approvals/approval.repository";
import { tryReserveBudget } from "@/modules/budget/budget.repository";
import { appendLedgerEntries, type LedgerEventInput } from "@/modules/ledger/ledger.repository";
import { listActivePolicies } from "@/modules/policies/policy.repository";
import { evaluateToolCall } from "@/modules/policies/policyEngine";
import {
  findToolCallByKey,
  insertToolCallIfNew,
  setToolCallOutcome,
  type ToolCallStatus,
} from "@/modules/toolCalls/toolCall.repository";
import { runToolAndSettleBudget } from "./runToolCall";

export const toolCallInputSchema = z.object({
  agentName: z.string().min(1),
  idempotencyKey: z.string().min(1).max(200),
  toolName: z.string().min(1),
  amountCents: z.number().int().min(0).default(0),
  payload: z.record(z.string(), z.unknown()).default({}),
});

export type ToolCallInput = z.infer<typeof toolCallInputSchema>;

export type GatewayOutcome =
  | "executed"
  | "pending_approval"
  | "blocked"
  | "budget_exceeded"
  | "rejected"
  | "failed";

export type GatewayResult = {
  toolCallId: string;
  outcome: GatewayOutcome;
  reason: string;
  result: Record<string, unknown> | null;
  approvalId: string | null;
  replayed: boolean; // true when this idempotency key was already processed
};

// The one entry point for every agent tool call.
// Everything below runs in ONE transaction: if anything fails, nothing is saved.
export async function handleToolCall(input: ToolCallInput): Promise<GatewayResult> {
  return withTransaction(async (client) => {
    const agent = await findAgentByName(client, input.agentName);

    const newCallId = await insertToolCallIfNew(client, {
      agentId: agent.id,
      idempotencyKey: input.idempotencyKey,
      toolName: input.toolName,
      amountCents: input.amountCents,
      payload: input.payload,
    });
    if (newCallId === null) return buildReplayResult(client, agent.id, input.idempotencyKey);

    const events: LedgerEventInput[] = [
      {
        toolCallId: newCallId,
        eventType: "call_received",
        payload: { agent: agent.name, toolName: input.toolName, amountCents: input.amountCents },
      },
    ];

    const policies = await listActivePolicies(client);
    const decision = evaluateToolCall(policies, { toolName: input.toolName, amountCents: input.amountCents });

    if (decision.action === "block") {
      return finishWithoutRunning(client, { callId: newCallId, status: "blocked", outcome: "blocked", reason: decision.reason, eventType: "call_blocked", events });
    }

    const budgetReserved = await tryReserveBudget(client, agent.id, input.amountCents);
    if (!budgetReserved) {
      return finishWithoutRunning(client, { callId: newCallId, status: "blocked", outcome: "budget_exceeded", reason: "Daily budget exceeded", eventType: "budget_exceeded", events });
    }

    if (decision.action === "require_approval") {
      const approvalId = await createApproval(client, newCallId);
      await setToolCallOutcome(client, newCallId, { status: "pending_approval", decisionReason: decision.reason });
      events.push({ toolCallId: newCallId, eventType: "approval_requested", payload: { approvalId, reason: decision.reason } });
      await appendLedgerEntries(client, events);
      return { toolCallId: newCallId, outcome: "pending_approval", reason: decision.reason, result: null, approvalId, replayed: false };
    }

    const run = await runToolAndSettleBudget(client, {
      id: newCallId,
      agentId: agent.id,
      toolName: input.toolName,
      amountCents: input.amountCents,
      payload: input.payload,
    });
    await appendLedgerEntries(client, [...events, ...run.events]);
    return {
      toolCallId: newCallId,
      outcome: run.status,
      reason: run.status === "executed" ? decision.reason : "Tool failed, budget released",
      result: run.result,
      approvalId: null,
      replayed: false,
    };
  });
}

type FinishInput = {
  callId: string;
  status: ToolCallStatus;
  outcome: GatewayOutcome;
  reason: string;
  eventType: string;
  events: LedgerEventInput[];
};

// For calls that end right away without running the tool (blocked / over budget).
// We still COMMIT, so the refusal itself is stored and appears in the audit log.
async function finishWithoutRunning(client: PoolClient, finish: FinishInput): Promise<GatewayResult> {
  await setToolCallOutcome(client, finish.callId, { status: finish.status, decisionReason: finish.reason });
  finish.events.push({ toolCallId: finish.callId, eventType: finish.eventType, payload: { reason: finish.reason } });
  await appendLedgerEntries(client, finish.events);
  return { toolCallId: finish.callId, outcome: finish.outcome, reason: finish.reason, result: null, approvalId: null, replayed: false };
}

// Same idempotency key as an earlier call: return the earlier answer, do nothing new.
async function buildReplayResult(client: PoolClient, agentId: string, idempotencyKey: string): Promise<GatewayResult> {
  const existing = await findToolCallByKey(client, agentId, idempotencyKey);
  const outcome: GatewayOutcome =
    existing.status === "blocked" && existing.decisionReason === "Daily budget exceeded" ? "budget_exceeded" : existing.status;
  return {
    toolCallId: existing.id,
    outcome,
    reason: existing.decisionReason ?? "",
    result: existing.result,
    approvalId: null,
    replayed: true,
  };
}
