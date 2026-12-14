import { AutoRefresh } from "@/components/AutoRefresh";
import { StressTestPanel } from "@/components/StressTestPanel";
import { Card, EmptyState, PageHeader, StatCard, StatusBadge, TABLE_HEAD, TABLE_ROW } from "@/components/ui";
import { formatDateTime, formatDollars } from "@/lib/format";
import { loadDashboardData } from "@/modules/dashboard/dashboard.service";

export const dynamic = "force-dynamic"; // always show live data, never a cached page

export default async function DashboardPage() {
  const { statusCounts, budgets, recentCalls, ledgerSize, chainCheck } = await loadDashboardData();

  return (
    <div className="space-y-6">
      <AutoRefresh everySeconds={5} />
      <PageHeader title="Dashboard" subtitle="Live view of every agent tool call passing through the gateway." />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <StatCard label="Waiting for approval" value={statusCounts.pending_approval} />
        <StatCard label="Executed" value={statusCounts.executed} />
        <StatCard label="Blocked / refused" value={statusCounts.blocked} />
        <StatCard label="Rejected by admin" value={statusCounts.rejected} />
        <StatCard
          label="Ledger"
          value={`${ledgerSize} entries`}
          hint={chainCheck.valid ? "✅ hash chain intact" : `❌ broken at #${chainCheck.brokenAtSeq}`}
        />
      </div>

      <Card title="Agent budgets (daily)">
        {budgets.length === 0 ? (
          <EmptyState>No agents yet. Run `npm run db:seed`.</EmptyState>
        ) : (
          <div className="space-y-4">
            {budgets.map((budget) => {
              const spentPercent = (budget.spentCents / budget.dailyLimitCents) * 100;
              const reservedPercent = (budget.reservedCents / budget.dailyLimitCents) * 100;
              return (
                <div key={budget.agentId}>
                  <div className="mb-1 flex flex-col gap-0.5 text-sm sm:flex-row sm:justify-between">
                    <span className="font-medium">{budget.agentName}</span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {formatDollars(budget.spentCents)} spent + {formatDollars(budget.reservedCents)} held of{" "}
                      {formatDollars(budget.dailyLimitCents)}
                    </span>
                  </div>
                  <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div className="bg-emerald-500" style={{ width: `${spentPercent}%` }} />
                    <div className="bg-amber-400" style={{ width: `${reservedPercent}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card title="Live stress test (ACID proof)">
        <StressTestPanel />
      </Card>

      <Card title="Recent tool calls">
        {recentCalls.length === 0 ? (
          <EmptyState>No calls yet. Send one to POST /api/gateway/tool-call.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={TABLE_HEAD}>
                  <th className="py-2">Time</th>
                  <th className="hidden sm:table-cell">Agent</th>
                  <th>Tool</th>
                  <th className="pr-2">Amount</th>
                  <th>Status</th>
                  <th className="hidden md:table-cell">Reason</th>
                </tr>
              </thead>
              <tbody>
                {recentCalls.map((call) => (
                  <tr key={call.id} className={TABLE_ROW}>
                    <td className="py-2 pr-2 text-xs sm:text-sm sm:whitespace-nowrap">{formatDateTime(call.createdAt)}</td>
                    <td className="hidden sm:table-cell">{call.agentName}</td>
                    <td className="pr-2 font-mono text-xs sm:text-sm">{call.toolName}</td>
                    <td>{formatDollars(call.amountCents)}</td>
                    <td><StatusBadge status={call.status} /></td>
                    <td className="hidden text-slate-500 md:table-cell dark:text-slate-400">{call.decisionReason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
