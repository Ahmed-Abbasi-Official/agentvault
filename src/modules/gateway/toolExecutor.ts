import { randomUUID } from "node:crypto";

// Mock tools. In a real product these would call Stripe / the database / GitHub.
// They are fake on purpose so the demo is safe and needs no API keys.

export type ToolRequest = {
  toolName: string;
  amountCents: number;
  payload: Record<string, unknown>;
};

export type ToolResult = Record<string, unknown>;

type ToolImplementation = (request: ToolRequest) => ToolResult;

const MOCK_TOOLS: Record<string, ToolImplementation> = {
  "stripe.refund": (request) => ({ refundId: `re_${randomUUID().slice(0, 8)}`, refundedCents: request.amountCents }),
  "stripe.charge": (request) => ({ chargeId: `ch_${randomUUID().slice(0, 8)}`, chargedCents: request.amountCents }),
  "github.merge_pr": (request) => ({ merged: true, pr: request.payload.pr ?? null }),
  "db.query": () => ({ rows: 3 }),
  "db.drop": () => ({ dropped: true }), // policies block this one; it should never run
};

export function executeTool(request: ToolRequest): ToolResult {
  if (request.payload.simulateFailure === true) {
    throw new Error("Simulated tool failure");
  }
  const tool = MOCK_TOOLS[request.toolName];
  if (!tool) return { ok: true, note: `mock result for ${request.toolName}` };
  return tool(request);
}
