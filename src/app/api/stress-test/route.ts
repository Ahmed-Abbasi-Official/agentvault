import { NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse, readJsonBody } from "@/lib/http";
import { runStressScenario } from "@/modules/stress/stressTest.service";

export const maxDuration = 60;

const stressRequestSchema = z.object({
  scenario: z.enum(["parallel_budget", "double_approve", "duplicate_calls"]),
});

export async function POST(request: Request) {
  try {
    const { scenario } = stressRequestSchema.parse(await readJsonBody(request));
    return NextResponse.json(await runStressScenario(scenario));
  } catch (error) {
    return errorResponse(error);
  }
}
