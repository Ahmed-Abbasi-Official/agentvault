import { PolicyForm } from "@/components/PolicyForm";
import { PolicyRowActions } from "@/components/PolicyRowActions";
import { Card, EmptyState, PageHeader, TABLE_HEAD, TABLE_ROW } from "@/components/ui";
import { getPool } from "@/lib/db/pool";
import { formatDollars } from "@/lib/format";
import { listPolicies } from "@/modules/policies/policy.repository";

export const dynamic = "force-dynamic";

export default async function PoliciesPage() {
  const policies = await listPolicies(getPool());

  return (
    <div className="space-y-6">
      <PageHeader title="Policies" subtitle="Rules that decide what an agent may do. The strictest matching rule wins." />

      <Card title="Add a rule">
        <PolicyForm />
      </Card>

      <Card title="Current rules">
        {policies.length === 0 ? (
          <EmptyState>No rules. Every call will run without a human check.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={TABLE_HEAD}>
                  <th className="py-2">Name</th>
                  <th>Tool</th>
                  <th>Rule</th>
                  <th>State</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {policies.map((policy) => (
                  <tr key={policy.id} className={`${TABLE_ROW} ${policy.isActive ? "" : "opacity-50"}`}>
                    <td className="py-2">{policy.name}</td>
                    <td className="font-mono">{policy.toolName}</td>
                    <td>
                      {policy.ruleType === "block_tool"
                        ? "🚫 Always block"
                        : `✋ Needs approval over ${formatDollars(policy.amountThresholdCents ?? 0)}`}
                    </td>
                    <td>{policy.isActive ? "Active" : "Disabled"}</td>
                    <td><PolicyRowActions policyId={policy.id} isActive={policy.isActive} /></td>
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
