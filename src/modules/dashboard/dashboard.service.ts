import { getPool } from "@/lib/db/pool";
import { countToolCallsByStatus, listRecentToolCalls } from "@/modules/toolCalls/toolCall.repository";
import { listBudgetsWithAgentNames } from "@/modules/budget/budget.repository";
import { listLedgerEntries, verifyLedgerIntegrity } from "@/modules/ledger/ledger.repository";

// Everything the dashboard page needs, loaded in parallel.
export async function loadDashboardData() {
  const db = getPool();
  const [statusCounts, budgets, recentCalls, latestLedger, chainCheck] = await Promise.all([
    countToolCallsByStatus(db),
    listBudgetsWithAgentNames(db),
    listRecentToolCalls(db, 8),
    listLedgerEntries(db, { newestFirst: true, limit: 1 }),
    verifyLedgerIntegrity(db),
  ]);

  return {
    statusCounts,
    budgets,
    recentCalls,
    ledgerSize: latestLedger[0]?.seq ?? 0,
    chainCheck,
  };
}
