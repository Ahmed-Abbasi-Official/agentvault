import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { closeDatabase, createTestAgent } from "./helpers";
import { getPool } from "../src/lib/db/pool";
import { withTransaction } from "../src/lib/db/withTransaction";
import { handleToolCall } from "../src/modules/gateway/gateway.service";
import { verifyLedgerIntegrity } from "../src/modules/ledger/ledger.repository";

describe("Audit ledger", () => {
  after(closeDatabase);

  it("refuses UPDATE and DELETE at the database level", async () => {
    const agent = await createTestAgent(10_000);
    await handleToolCall({ agentName: agent.name, idempotencyKey: "x", toolName: "stripe.charge", amountCents: 100, payload: {} });

    await assert.rejects(getPool().query("UPDATE ledger_entries SET event_type = 'hacked'"), /append-only/);
    await assert.rejects(getPool().query("DELETE FROM ledger_entries"), /append-only/);
  });

  it("detects tampering even if someone bypasses the trigger", async () => {
    const agent = await createTestAgent(10_000);
    await handleToolCall({ agentName: agent.name, idempotencyKey: "y", toolName: "stripe.charge", amountCents: 100, payload: {} });

    // We tamper inside a transaction and then ROLLBACK, so the real ledger stays clean.
    const rollbackMarker = new Error("rollback on purpose");
    await assert.rejects(
      withTransaction(async (client) => {
        await client.query("ALTER TABLE ledger_entries DISABLE TRIGGER ledger_no_update_or_delete");
        await client.query(`UPDATE ledger_entries SET payload = '{"amountCents": 1}' WHERE seq = (SELECT max(seq) - 1 FROM ledger_entries)`);

        const result = await verifyLedgerIntegrity(client);
        assert.equal(result.valid, false);
        throw rollbackMarker;
      }),
      rollbackMarker,
    );

    assert.equal((await verifyLedgerIntegrity(getPool())).valid, true);
  });
});
