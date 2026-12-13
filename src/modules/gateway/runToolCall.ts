import type { Db } from "@/lib/db/types";
import { commitReservedBudget, releaseReservedBudget } from "@/modules/budget/budget.repository";
import type { LedgerEventInput } from "@/modules/ledger/ledger.repository";
import { setToolCallOutcome, type ToolCall } from "@/modules/toolCalls/toolCall.repository";
import { executeTool } from "./toolExecutor";

export type RunResult = {
  status: "executed" | "failed";
  result: Record<string, unknown> | null;
  events: LedgerEventInput[];
};

type CallToRun = Pick<ToolCall, "id" | "agentId" | "toolName" | "amountCents" | "payload">;

// Runs a tool whose budget is already reserved, then settles that budget:
//   success -> reserved money becomes spent
//   failure -> reserved money is released
// Used by both the gateway (low-risk calls) and the approval flow (after a human says yes).
export async function runToolAndSettleBudget(db: Db, call: CallToRun): Promise<RunResult> {
  try {
    const result = executeTool({ toolName: call.toolName, amountCents: call.amountCents, payload: call.payload });
    await commitReservedBudget(db, call.agentId, call.amountCents);
    await setToolCallOutcome(db, call.id, { status: "executed", decisionReason: "Executed successfully", result });
    return {
      status: "executed",
      result,
      events: [{ toolCallId: call.id, eventType: "call_executed", payload: { amountCents: call.amountCents, result } }],
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown tool error";
    await releaseReservedBudget(db, call.agentId, call.amountCents);
    await setToolCallOutcome(db, call.id, { status: "failed", decisionReason: message });
    return {
      status: "failed",
      result: null,
      events: [{ toolCallId: call.id, eventType: "call_failed", payload: { amountCents: call.amountCents, error: message } }],
    };
  }
}
