import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/http";
import { approveRequest } from "@/modules/approvals/approval.service";

const FAKE_ADMIN = "admin"; // no login in this project

export async function POST(_request: Request, context: RouteContext<"/api/approvals/[id]/approve">) {
  try {
    const { id } = await context.params;
    return NextResponse.json(await approveRequest(id, FAKE_ADMIN));
  } catch (error) {
    return errorResponse(error);
  }
}
