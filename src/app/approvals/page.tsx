import { ApprovalActions } from "@/components/ApprovalActions";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Card, EmptyState, PageHeader, StatusBadge, TABLE_HEAD, TABLE_ROW } from "@/components/ui";
import { getPool } from "@/lib/db/pool";
import { formatDateTime, formatDollars } from "@/lib/format";
import { listApprovals } from "@/modules/approvals/approval.repository";

export const dynamic = "force-dynamic";

export default async function ApprovalsPage() {
  const allApprovals = await listApprovals(getPool(), false);
  const pending = allApprovals.filter((approval) => approval.approvalStatus === "pending");
  const decided = allApprovals.filter((approval) => approval.approvalStatus !== "pending");

  return (
    <div className="space-y-6">
      <AutoRefresh everySeconds={4} />
      <PageHeader title="Approvals" subtitle="High-risk or expensive tool calls wait here until a human decides." />

      <Card title={`Waiting for a decision (${pending.length})`}>
        {pending.length === 0 ? (
          <EmptyState>Nothing waiting. 🎉</EmptyState>
        ) : (
          <div className="space-y-3">
            {pending.map((approval) => (
              <div
                key={approval.approvalId}
                className="flex flex-col gap-4 rounded-lg sm:flex-row sm:items-center sm:justify-between border border-amber-300 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/30"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">
                    <span className="font-mono">{approval.call.toolName}</span> · {formatDollars(approval.call.amountCents)}
                  </div>
                  <div className="text-sm text-slate-600 dark:text-slate-300">
                    Agent <b>{approval.agentName}</b> · {formatDateTime(approval.requestedAt)}
                  </div>
                  <div className="text-sm text-slate-500 dark:text-slate-400">Why: {approval.call.decisionReason}</div>
                  <pre className="mt-1 max-w-full overflow-x-auto text-xs text-slate-500 dark:text-slate-400">
                    {JSON.stringify(approval.call.payload)}
                  </pre>
                </div>
                <ApprovalActions approvalId={approval.approvalId} />
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="Decision history">
        {decided.length === 0 ? (
          <EmptyState>No decisions yet.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={TABLE_HEAD}>
                  <th className="py-2">Decided</th>
                  <th className="hidden sm:table-cell">Agent</th>
                  <th>Tool</th>
                  <th className="pr-2">Amount</th>
                  <th>Decision</th>
                  <th className="hidden sm:table-cell">By</th>
                </tr>
              </thead>
              <tbody>
                {decided.map((approval) => (
                  <tr key={approval.approvalId} className={TABLE_ROW}>
                    <td className="py-2 pr-2 text-xs sm:text-sm sm:whitespace-nowrap">{approval.decidedAt && formatDateTime(approval.decidedAt)}</td>
                    <td className="hidden sm:table-cell">{approval.agentName}</td>
                    <td className="pr-2 font-mono text-xs sm:text-sm">{approval.call.toolName}</td>
                    <td>{formatDollars(approval.call.amountCents)}</td>
                    <td><StatusBadge status={approval.approvalStatus} /></td>
                    <td className="hidden sm:table-cell">{approval.decidedBy}</td>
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
