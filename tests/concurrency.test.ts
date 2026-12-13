import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { closeDatabase, createTestAgent } from "./helpers";
import { getPool } from "../src/lib/db/pool";
import { getBudgetForAgent } from "../src/modules/budget/budget.repository";
import { handleToolCall } from "../src/modules/gateway/gateway.service";
import { verifyLedgerIntegrity } from "../src/modules/ledger/ledger.repository";

describe("Isolation: parallel calls against one budget", () => {
  after(closeDatabase);

  it("never spends more than the daily limit", async () => {
    const agent = await createTestAgent(10_000); // $100
    const results = await Promise.all(
      Array.from({ length: 50 }, (_, i) =>
        handleToolCall({ agentName: agent.name, idempotencyKey: `c-${i}`, toolName: "stripe.charge", amountCents: 500, payload: {} }),
      ),
    );

    const executed = results.filter((r) => r.outcome === "executed").length;
    const refused = results.filter((r) => r.outcome === "budget_exceeded").length;
    const budget = await getBudgetForAgent(getPool(), agent.id);

    assert.equal(executed, 20);
    assert.equal(refused, 30);
    assert.equal(budget.spentCents, 10_000);
    assert.equal(budget.reservedCents, 0);
  });

  it("keeps the ledger chain valid after heavy parallel writes", async () => {
    const integrity = await verifyLedgerIntegrity(getPool());
    assert.equal(integrity.valid, true);
  });
});
