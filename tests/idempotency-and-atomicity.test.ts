import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { closeDatabase, createTestAgent } from "./helpers";
import { getPool } from "../src/lib/db/pool";
import { withTransaction } from "../src/lib/db/withTransaction";
import { getBudgetForAgent } from "../src/modules/budget/budget.repository";
import { handleToolCall } from "../src/modules/gateway/gateway.service";

after(closeDatabase);

describe("Idempotency", () => {
  it("same key sent 20 times at once runs the tool only once", async () => {
    const agent = await createTestAgent(10_000);
    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        handleToolCall({ agentName: agent.name, idempotencyKey: "same", toolName: "stripe.charge", amountCents: 500, payload: {} }),
      ),
    );

    assert.equal(results.filter((r) => !r.replayed).length, 1);
    assert.equal(new Set(results.map((r) => r.toolCallId)).size, 1);
    assert.equal((await getBudgetForAgent(getPool(), agent.id)).spentCents, 500);
  });

  it("a double refund with the same key is only refunded once", async () => {
    const agent = await createTestAgent(10_000);
    const input = { agentName: agent.name, idempotencyKey: "refund-42", toolName: "stripe.refund", amountCents: 3_000, payload: {} };
    await handleToolCall(input);
    const second = await handleToolCall(input);

    assert.equal(second.replayed, true);
    assert.equal((await getBudgetForAgent(getPool(), agent.id)).spentCents, 3_000);
  });
});

describe("Atomicity and policies", () => {
  it("rolls back every change when the transaction throws", async () => {
    const name = `rollback-${Date.now()}`;
    await assert.rejects(
      withTransaction(async (client) => {
        await client.query("INSERT INTO agents (name) VALUES ($1)", [name]);
        throw new Error("something went wrong halfway");
      }),
    );
    const found = await getPool().query("SELECT 1 FROM agents WHERE name = $1", [name]);
    assert.equal(found.rowCount, 0);
  });

  it("a failing tool releases its reserved budget", async () => {
    const agent = await createTestAgent(10_000);
    const result = await handleToolCall({ agentName: agent.name, idempotencyKey: "boom", toolName: "stripe.charge", amountCents: 700, payload: { simulateFailure: true } });

    assert.equal(result.outcome, "failed");
    const budget = await getBudgetForAgent(getPool(), agent.id);
    assert.equal(budget.reservedCents, 0);
    assert.equal(budget.spentCents, 0);
  });

  it("blocks db.drop and the refusal is stored", async () => {
    const agent = await createTestAgent(10_000);
    const result = await handleToolCall({ agentName: agent.name, idempotencyKey: "drop", toolName: "db.drop", amountCents: 0, payload: {} });

    assert.equal(result.outcome, "blocked");
    const stored = await getPool().query("SELECT status FROM tool_calls WHERE id = $1", [result.toolCallId]);
    assert.equal(stored.rows[0].status, "blocked");
  });

  it("small refunds run straight away, big ones wait for a human", async () => {
    const agent = await createTestAgent(50_000);
    const small = await handleToolCall({ agentName: agent.name, idempotencyKey: "s", toolName: "stripe.refund", amountCents: 2_000, payload: {} });
    const big = await handleToolCall({ agentName: agent.name, idempotencyKey: "b", toolName: "stripe.refund", amountCents: 9_000, payload: {} });

    assert.equal(small.outcome, "executed");
    assert.equal(big.outcome, "pending_approval");
  });
});
