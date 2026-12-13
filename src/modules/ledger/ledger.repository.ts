import type { Db } from "@/lib/db/types";
import { GENESIS_HASH, computeEntryHash, verifyChain, type ChainCheckResult } from "@/lib/hashing/hashChain";

export type LedgerEventInput = {
  toolCallId: string | null;
  eventType: string;
  payload: Record<string, unknown>;
};

export type LedgerEntry = {
  seq: number;
  toolCallId: string | null;
  eventType: string;
  payload: Record<string, unknown>;
  prevHash: string;
  entryHash: string;
  createdAt: string;
};

const LEDGER_COLUMNS = `
  seq,
  tool_call_id AS "toolCallId",
  event_type AS "eventType",
  payload,
  prev_hash AS "prevHash",
  entry_hash AS "entryHash",
  created_at AS "createdAt"
`;

// Makes sure the payload only holds plain JSON values (no undefined, no Dates),
// so the hash we compute is identical to the hash we can recompute after reading it back.
function toPlainJson(payload: Record<string, unknown>): Record<string, unknown> {
  return JSON.parse(JSON.stringify(payload));
}

// Adds events to the hash chain. Locking the single ledger_head row means
// only ONE transaction can append at a time, so the chain can never fork.
//
// Lock order rule for the whole app: lock budget / approval rows FIRST,
// append to the ledger LAST. That keeps transactions from deadlocking.
export async function appendLedgerEntries(db: Db, events: LedgerEventInput[]): Promise<void> {
  if (events.length === 0) return;

  const headResult = await db.query<{ lastSeq: number; lastHash: string }>(
    `SELECT last_seq AS "lastSeq", last_hash AS "lastHash" FROM ledger_head WHERE id = 1 FOR UPDATE`,
  );
  let { lastSeq, lastHash } = headResult.rows[0];

  for (const event of events) {
    const seq = lastSeq + 1;
    const payload = toPlainJson(event.payload);
    const entryHash = computeEntryHash({
      seq,
      eventType: event.eventType,
      toolCallId: event.toolCallId,
      payload,
      prevHash: lastHash,
    });

    await db.query(
      `INSERT INTO ledger_entries (seq, tool_call_id, event_type, payload, prev_hash, entry_hash)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [seq, event.toolCallId, event.eventType, JSON.stringify(payload), lastHash, entryHash],
    );
    lastSeq = seq;
    lastHash = entryHash;
  }

  await db.query("UPDATE ledger_head SET last_seq = $1, last_hash = $2 WHERE id = 1", [lastSeq, lastHash]);
}

export async function listLedgerEntries(db: Db, options: { newestFirst: boolean; limit?: number }): Promise<LedgerEntry[]> {
  const direction = options.newestFirst ? "DESC" : "ASC";
  const limitClause = options.limit ? `LIMIT ${Math.floor(options.limit)}` : "";
  const result = await db.query<LedgerEntry>(
    `SELECT ${LEDGER_COLUMNS} FROM ledger_entries ORDER BY seq ${direction} ${limitClause}`,
  );
  return result.rows;
}

// Recomputes every hash from the beginning and checks the chain is intact.
export async function verifyLedgerIntegrity(db: Db): Promise<ChainCheckResult> {
  const entries = await listLedgerEntries(db, { newestFirst: false });
  return verifyChain(entries);
}

export { GENESIS_HASH };
