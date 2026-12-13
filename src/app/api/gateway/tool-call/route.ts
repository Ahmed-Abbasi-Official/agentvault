import { NextResponse } from "next/server";
import { errorResponse, readJsonBody } from "@/lib/http";
import { handleToolCall, toolCallInputSchema, type GatewayOutcome } from "@/modules/gateway/gateway.service";

// HTTP status for each outcome, so agents can react without parsing the body.
const STATUS_BY_OUTCOME: Record<GatewayOutcome, number> = {
  executed: 200,
  pending_approval: 202,
  blocked: 403,
  budget_exceeded: 402,
  rejected: 403,
  failed: 502,
};

export async function POST(request: Request) {
  try {
    const input = toolCallInputSchema.parse(await readJsonBody(request));
    const result = await handleToolCall(input);
    return NextResponse.json(result, { status: STATUS_BY_OUTCOME[result.outcome] });
  } catch (error) {
    return errorResponse(error);
  }
}
