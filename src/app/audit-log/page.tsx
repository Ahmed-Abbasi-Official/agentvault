import { AutoRefresh } from "@/components/AutoRefresh";
import { Card, EmptyState, PageHeader, TABLE_HEAD, TABLE_ROW } from "@/components/ui";
import { getPool } from "@/lib/db/pool";
import { formatDateTime, shortHash, shortId } from "@/lib/format";
import { listLedgerEntries, verifyLedgerIntegrity } from "@/modules/ledger/ledger.repository";

export const dynamic = "force-dynamic";

export default async function AuditLogPage() {
  const db = getPool();
  const [entries, chainCheck] = await Promise.all([
    listLedgerEntries(db, { newestFirst: true, limit: 200 }),
    verifyLedgerIntegrity(db),
  ]);

  return (
    <div className="space-y-6">
      <AutoRefresh everySeconds={6} />
      <PageHeader
        title="Audit Log"
        subtitle="Append-only history. Every entry contains the SHA-256 hash of the entry before it, so editing the past breaks the chain."
      />

      <div
        className={`rounded-xl border p-4 text-sm font-medium ${
          chainCheck.valid
            ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300"
            : "border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300"
        }`}
      >
        {chainCheck.valid
          ? `✅ Chain verified: ${chainCheck.checkedEntries} entries, every hash recomputed and matching.`
          : `❌ TAMPERING DETECTED at entry #${chainCheck.brokenAtSeq}: ${chainCheck.reason}`}
      </div>

      <Card title={`Latest entries (showing ${entries.length})`}>
        {entries.length === 0 ? (
          <EmptyState>The ledger is empty.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={TABLE_HEAD}>
                  <th className="py-2">#</th>
                  <th>Time</th>
                  <th>Event</th>
                  <th className="hidden md:table-cell">Call</th>
                  <th className="hidden sm:table-cell">Details</th>
                  <th className="hidden lg:table-cell">Prev hash</th>
                  <th>Hash</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.seq} className={`${TABLE_ROW} align-top`}>
                    <td className="py-2 font-mono">{entry.seq}</td>
                    <td className="pr-2 text-xs sm:text-sm sm:whitespace-nowrap">{formatDateTime(entry.createdAt)}</td>
                    <td className="font-medium">{entry.eventType}</td>
                    <td className="hidden font-mono md:table-cell">{entry.toolCallId ? shortId(entry.toolCallId) : "—"}</td>
                    <td className="hidden max-w-xs break-all font-mono sm:table-cell text-xs text-slate-500 dark:text-slate-400">
                      {JSON.stringify(entry.payload)}
                    </td>
                    <td className="hidden font-mono text-xs text-slate-500 lg:table-cell dark:text-slate-400">{shortHash(entry.prevHash)}</td>
                    <td className="font-mono text-xs">{shortHash(entry.entryHash)}</td>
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
