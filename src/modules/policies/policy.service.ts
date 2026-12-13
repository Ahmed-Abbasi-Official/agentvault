import { withTransaction } from "@/lib/db/withTransaction";
import { NotFoundError } from "@/lib/errors";
import { appendLedgerEntries } from "@/modules/ledger/ledger.repository";
import {
  deletePolicyById,
  insertPolicy,
  setPolicyActive,
  type NewPolicy,
  type Policy,
} from "./policy.repository";

// Policy changes are security-relevant, so each one is written to the audit ledger
// in the same transaction as the change itself.

export async function createPolicy(newPolicy: NewPolicy): Promise<Policy> {
  return withTransaction(async (client) => {
    const policy = await insertPolicy(client, newPolicy);
    await appendLedgerEntries(client, [
      { toolCallId: null, eventType: "policy_created", payload: { policyId: policy.id, name: policy.name, ruleType: policy.ruleType, toolName: policy.toolName, amountThresholdCents: policy.amountThresholdCents } },
    ]);
    return policy;
  });
}

export async function togglePolicy(policyId: string, isActive: boolean): Promise<Policy> {
  return withTransaction(async (client) => {
    const policy = await setPolicyActive(client, policyId, isActive);
    if (!policy) throw new NotFoundError("Policy not found");
    await appendLedgerEntries(client, [
      { toolCallId: null, eventType: isActive ? "policy_enabled" : "policy_disabled", payload: { policyId, name: policy.name } },
    ]);
    return policy;
  });
}

export async function removePolicy(policyId: string): Promise<void> {
  await withTransaction(async (client) => {
    const policy = await deletePolicyById(client, policyId);
    if (!policy) throw new NotFoundError("Policy not found");
    await appendLedgerEntries(client, [
      { toolCallId: null, eventType: "policy_deleted", payload: { policyId, name: policy.name } },
    ]);
  });
}
