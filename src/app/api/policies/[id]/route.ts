import { NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse, readJsonBody } from "@/lib/http";
import { removePolicy, togglePolicy } from "@/modules/policies/policy.service";

const toggleSchema = z.object({ isActive: z.boolean() });

export async function PATCH(request: Request, context: RouteContext<"/api/policies/[id]">) {
  try {
    const { id } = await context.params;
    const { isActive } = toggleSchema.parse(await readJsonBody(request));
    return NextResponse.json(await togglePolicy(id, isActive));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext<"/api/policies/[id]">) {
  try {
    const { id } = await context.params;
    await removePolicy(id);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return errorResponse(error);
  }
}
