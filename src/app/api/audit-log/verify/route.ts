import { NextResponse } from "next/server";
import { getPool } from "@/lib/db/pool";
import { errorResponse } from "@/lib/http";
import { verifyLedgerIntegrity } from "@/modules/ledger/ledger.repository";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await verifyLedgerIntegrity(getPool()));
  } catch (error) {
    return errorResponse(error);
  }
}
