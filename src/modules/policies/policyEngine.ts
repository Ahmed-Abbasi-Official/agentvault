import type { Policy } from "./policy.repository";

export type ToolCallToCheck = { toolName: string; amountCents: number };

export type PolicyDecision =
  | { action: "allow"; reason: string }
  | { action: "block"; reason: string }
  | { action: "require_approval"; reason: string };

function policyAppliesToTool(policy: Policy, toolName: string): boolean {
  return policy.toolName === "*" || policy.toolName === toolName;
}

function formatDollars(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

// Pure function: same inputs always give the same answer, no database access.
// Strictest rule wins: a block beats an approval, an approval beats allow.
export function evaluateToolCall(policies: Policy[], call: ToolCallToCheck): PolicyDecision {
  const matchingPolicies = policies.filter((policy) => policy.isActive && policyAppliesToTool(policy, call.toolName));

  const blockingPolicy = matchingPolicies.find((policy) => policy.ruleType === "block_tool");
  if (blockingPolicy) {
    return { action: "block", reason: `Blocked by policy "${blockingPolicy.name}"` };
  }

  const approvalPolicy = matchingPolicies.find(
    (policy) =>
      policy.ruleType === "approval_over_amount" &&
      policy.amountThresholdCents !== null &&
      call.amountCents > policy.amountThresholdCents,
  );
  if (approvalPolicy) {
    return {
      action: "require_approval",
      reason: `${formatDollars(call.amountCents)} is over ${formatDollars(approvalPolicy.amountThresholdCents!)} ("${approvalPolicy.name}")`,
    };
  }

  return { action: "allow", reason: "No policy matched, low risk" };
}
