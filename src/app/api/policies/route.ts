import { NextResponse } from "next/server";
import { z } from "zod";
import { getPool } from "@/lib/db/pool";
import { errorResponse, readJsonBody } from "@/lib/http";
import { listPolicies } from "@/modules/policies/policy.repository";
import { createPolicy } from "@/modules/policies/policy.service";

const newPolicySchema = z
  .object({
    name: z.string().min(1).max(120),
    ruleType: z.enum(["block_tool", "approval_over_amount"]),
    toolName: z.string().min(1),
    amountThresholdCents: z.number().int().min(0).nullable().default(null),
  })
  .refine((policy) => (policy.ruleType === "approval_over_amount") === (policy.amountThresholdCents !== null), {
    message: "amountThresholdCents is required for approval rules and must be empty for block rules",
  });

export async function GET() {
  try {
    return NextResponse.json(await listPolicies(getPool()));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const newPolicy = newPolicySchema.parse(await readJsonBody(request));
    return NextResponse.json(await createPolicy(newPolicy), { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
