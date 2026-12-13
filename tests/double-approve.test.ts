import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { closeDatabase, createTestAgent } from "./helpers";
import { getPool } from "../src/lib/db/pool";
import { AlreadyDecidedError } from "../src/lib/errors";
import { approveRequest, rejectRequest } from "../src/modules/approvals/approval.service";
import { getBudgetForAgent } from "../src/modules/budget/budget.repository";
import { handleToolCall } from "../src/modules/gateway/gateway.service";

async function createPendingRefund(agentName: string, key: string) {
  const call = await handleToolCall({ agentName, idempotencyKey: key, toolName: "stripe.refund", amountCents: 8_000, payload: {} });
  assert.equal(call.outcome, "pending_approval");
  return call;
}

describe("Approvals", () => {
  after(closeDatabase);

  it("two admins approving at once: exactly one wins, tool runs once", async () => {
    const agent = await createTestAgent(20_000);
    const call = await createPendingRefund(agent.name, "r1");

    const attempts = await Promise.allSettled([approveRequest(call.approvalId!, "alice"), approveRequest(call.approvalId!, "bob")]);
    const winners = attempts.filter((a) => a.status === "fulfilled");
    const losers = attempts.filter((a) => a.status === "rejected");

    assert.equal(winners.length, 1);
    assert.equal(losers.length, 1);
    assert.ok((losers[0] as PromiseRejectedResult).reason instanceof AlreadyDecidedError);

    const budget = await getBudgetForAgent(getPool(), agent.id);
    assert.equal(budget.spentCents, 8_000);
    assert.equal(budget.reservedCents, 0);
  });

  it("pending call holds budget; reject gives it back", async () => {
    const agent = await createTestAgent(20_000);
    const call = await createPendingRefund(agent.name, "r2");
    assert.equal((await getBudgetForAgent(getPool(), agent.id)).reservedCents, 8_000);

    await rejectRequest(call.approvalId!, "alice");
    const budget = await getBudgetForAgent(getPool(), agent.id);
    assert.equal(budget.reservedCents, 0);
    assert.equal(budget.spentCents, 0);
  });

  it("approve and reject racing: only one decision is applied", async () => {
    const agent = await createTestAgent(20_000);
    const call = await createPendingRefund(agent.name, "r3");

    const attempts = await Promise.allSettled([approveRequest(call.approvalId!, "alice"), rejectRequest(call.approvalId!, "bob")]);
    assert.equal(attempts.filter((a) => a.status === "fulfilled").length, 1);

    const budget = await getBudgetForAgent(getPool(), agent.id);
    assert.equal(budget.reservedCents, 0);
    assert.ok(budget.spentCents === 8_000 || budget.spentCents === 0);
  });
});
