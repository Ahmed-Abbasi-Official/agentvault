import { PolicyForm } from "@/components/PolicyForm";
import { PolicyRowActions } from "@/components/PolicyRowActions";
import { Card, EmptyState, PageHeader } from "@/components/ui";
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
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {policies.map((policy) => (
              <li
                key={policy.id}
                className={`flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between ${policy.isActive ? "" : "opacity-50"}`}
              >
                <div className="min-w-0">
                  <div className="font-medium">{policy.name}</div>
                  <div className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                    <span className="font-mono">{policy.toolName}</span> ·{" "}
                    {policy.ruleType === "block_tool"
                      ? "🚫 Always block"
                      : `✋ Needs approval over ${formatDollars(policy.amountThresholdCents ?? 0)}`}{" "}
                    · {policy.isActive ? "Active" : "Disabled"}
                  </div>
                </div>
                <PolicyRowActions policyId={policy.id} isActive={policy.isActive} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
